import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { toSearchDocument, type ProductForIndex, type SearchDocument } from '../src/search/search.types';

/** Test data and a small stand-in for the Meilisearch HTTP API. Only used by the *.spec.ts files. */

const category = (id: string, slug: string, name: string, parent_id: string | null = null, attribute_schema?: unknown) => ({
  id,
  slug,
  name,
  parent_id,
  attribute_schema,
});
export const CATEGORIES = {
  bangles: category('c-bangles', 'bangles', 'Bangles'),
  chudi: category('c-chudi', 'chudi-bangles', 'Chudi Bangles', 'c-bangles'),
  rings: category('c-rings', 'rings', 'Rings', null, [{ key: 'ring_size', label: 'Ring size' }]),
  necklaces: category('c-necklace', 'necklace', 'Necklaces'),
  coins: category('c-coins', 'coins-bullion', 'Coins & Bullion'),
};

let clock = Date.UTC(2026, 0, 1);
export function product(sku: string, over: Partial<ProductForIndex> & { metal?: string; karat?: string } = {}): ProductForIndex {
  const { metal, karat, ...rest } = over;
  clock += 60_000;
  return {
    id: sku,
    sku,
    slug: sku.toLowerCase(),
    name: sku,
    category: CATEGORIES.bangles,
    category_id: rest.category?.id ?? CATEGORIES.bangles.id,
    collection_id: null,
    is_featured: false,
    images: [],
    created_at: new Date(clock),
    updated_at: new Date(clock),
    ...(metal ? { components: [{ component_type: 'METAL', material: metal, purity: karat, weight: 5 }] } : {}),
    ...rest,
  };
}

const diamond = { component_type: 'DIAMOND', material: 'DIAMOND', purity: 'VVS', weight: 0.4 };
const silverWithoutWeight = { component_type: 'METAL', material: 'SILVER', purity: '92.5' };
const gold18 = { component_type: 'METAL', material: 'GOLD', purity: '18K', weight: 4 };

/** Gold in every purity, silver, platinum, diamond-studded gold, gold and silver coins, different prices and stock. */
export function catalogue(): SearchDocument[] {
  const inStock = (...ids: string[]) => ids.map((branch_id) => ({ branch_id, availability_status: 'ACTIVE', stock_quantity: 1, branch: { status: 'ACTIVE' } }));
  return [
    ...['24K', '22K', '20K', '18K', '14K', '9K'].map((karat, i) => product(`BANGLE-${karat}`, { name: `Gold Bangles ${karat}`, metal: 'GOLD', karat, price: 10_000 * (i + 1) })),
    product('BANGLE-22K-B', { name: 'Temple Bangles', metal: 'GOLD', karat: '22K', net_weight: 48.5, price: 90_000, brand: 'Heritage', branches: inStock('b-gold') }),
    product('CHUDI-22K', { name: 'Chudi Set', category: CATEGORIES.chudi, metal: 'GOLD', karat: '22K', price: 45_000 }),
    product('RING-DIA-12', { name: 'Solitaire Ring', category: CATEGORIES.rings, components: [gold18, diamond], attributes: { ring_size: '12' }, price: 80_000, is_featured: true }),
    product('RING-DIA-14', { name: 'Halo Ring', category: CATEGORIES.rings, components: [gold18, diamond], attributes: { ring_size: '14' }, branches: inStock('b-gold', 'b-race') }),
    product('RING-PT', { name: 'Platinum Band', category: CATEGORIES.rings, metal: 'PLATINUM', karat: '950', attributes: { ring_size: '12' }, price: 38_000 }),
    product('SILVER-N', { name: 'Silver Necklace', category: CATEGORIES.necklaces, components: [silverWithoutWeight], price: 9_000, description: 'Copied text about a 22 Karat Gold set' }),
    product('COIN-GOLD', { name: 'Lakshmi 10g', category: CATEGORIES.coins, metal: 'GOLD', karat: '24K', price: 130_000 }),
    product('COIN-SILVER', { name: 'Gift 20g', category: CATEGORIES.necklaces, product_type: 'COIN', metal: 'SILVER', karat: '999', price: 3_500 }),
  ].map(toSearchDocument);
}

type Condition = (doc: Record<string, unknown>) => boolean;
const valueAt = (doc: Record<string, unknown>, field: string): unknown[] => {
  const value = field.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], doc);
  return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value];
};

/** Understands exactly the filters the backend sends, and refuses anything else. */
function condition(expression: string): Condition {
  let m = /^([\w.]+) IN \[(.*)\]$/.exec(expression);
  if (m) {
    const wanted = JSON.parse(`[${m[2]}]`) as string[];
    return (doc) => valueAt(doc, m![1]).some((v) => wanted.includes(String(v)));
  }
  m = /^([\w.]+) = (true|false)$/.exec(expression);
  if (m) return (doc) => valueAt(doc, m![1]).includes(m![2] === 'true');
  m = /^([\w.]+) (>=|<=) ([\d.]+)$/.exec(expression);
  if (m) return (doc) => valueAt(doc, m![1]).some((v) => (m![2] === '>=' ? Number(v) >= Number(m![3]) : Number(v) <= Number(m![3])));
  throw new Error(`Unexpected filter: ${expression}`);
}

type Index = { docs: Map<string, SearchDocument>; settings: Record<string, unknown> };
type Query = { indexUid: string; q: string; filter: string[]; facets: string[]; sort?: string[]; page: number; hitsPerPage: number };

/** In-memory Meilisearch: indexes, tasks, swap and multi-search. Word matching is plain "contains". */
export class FakeMeilisearch {
  readonly indexes = new Map<string, Index>();
  readonly requests: Array<{ method: string; path: string; key?: string }> = [];
  readonly queries: Query[][] = [];
  /** Set to answer every request with this status. */
  down = false;
  /** Set to make document updates fail as a task. */
  rejectDocuments = false;
  host = '';
  private server?: Server;
  private tasks: Array<{ uid: number; status: string; error: unknown }> = [];

  async start() {
    this.server = createServer((req, res) => {
      void this.handle(req).then(
        ({ status, body }) => {
          res.writeHead(status, { 'content-type': 'application/json' });
          res.end(body === undefined ? undefined : JSON.stringify(body));
        },
        (err: Error) => {
          res.writeHead(400, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ message: err.message, code: 'bad_request', type: 'invalid_request', link: '' }));
        },
      );
    });
    await new Promise<void>((resolve) => this.server!.listen(0, '127.0.0.1', resolve));
    this.host = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }

  stop() {
    return new Promise<void>((resolve) => {
      this.server?.closeAllConnections();
      this.server?.close(() => resolve());
    });
  }

  private task(error: unknown = null) {
    const uid = this.tasks.length;
    this.tasks.push({ uid, status: error ? 'failed' : 'succeeded', error });
    return { status: 202, body: { taskUid: uid, status: 'enqueued', type: 'documentAdditionOrUpdate', indexUid: null, enqueuedAt: new Date().toISOString() } };
  }

  private async handle(req: IncomingMessage): Promise<{ status: number; body?: unknown }> {
    let raw = '';
    for await (const chunk of req) raw += String(chunk);
    const path = req.url!.split('?')[0];
    const method = req.method!;
    this.requests.push({ method, path, key: req.headers.authorization });
    if (this.down) return { status: 503, body: { message: 'down', code: 'unavailable', type: 'internal', link: '' } };
    const body = raw ? (JSON.parse(raw) as unknown) : undefined;
    const part = path.split('/').filter(Boolean);

    if (path === '/stats') {
      return { status: 200, body: { databaseSize: 0, lastUpdate: null, indexes: Object.fromEntries([...this.indexes].map(([k, v]) => [k, { numberOfDocuments: v.docs.size, isIndexing: false, fieldDistribution: {} }])) } };
    }
    if (part[0] === 'tasks') {
      const t = this.tasks[Number(part[1])];
      return { status: 200, body: { ...t, indexUid: null, type: 'documentAdditionOrUpdate', details: {}, canceledBy: null, duration: null, enqueuedAt: null, startedAt: null, finishedAt: null } };
    }
    if (path === '/indexes' && method === 'POST') {
      const { uid } = body as { uid: string };
      if (this.indexes.has(uid)) return this.task({ message: `Index ${uid} already exists`, code: 'index_already_exists' });
      this.indexes.set(uid, { docs: new Map(), settings: {} });
      return this.task();
    }
    if (path === '/swap-indexes') {
      const [{ indexes: pair }] = body as [{ indexes: [string, string] }];
      const [a, b] = pair.map((uid) => this.indexes.get(uid));
      if (!a || !b) return this.task({ message: 'Index not found', code: 'index_not_found' });
      this.indexes.set(pair[0], b).set(pair[1], a);
      return this.task();
    }
    if (path === '/multi-search') return { status: 200, body: { results: this.search((body as { queries: Query[] }).queries) } };

    const index = this.indexes.get(part[1]);
    if (part.length === 2 && method === 'DELETE') {
      const existed = this.indexes.delete(part[1]);
      return this.task(existed ? null : { message: 'Index not found', code: 'index_not_found' });
    }
    if (!index) return { status: 404, body: { message: `Index ${part[1]} not found`, code: 'index_not_found', type: 'invalid_request', link: '' } };
    if (part[2] === 'settings') {
      index.settings = body as Record<string, unknown>;
      return this.task();
    }
    if (part[2] === 'documents') {
      if (this.rejectDocuments) return this.task({ message: 'invalid document', code: 'invalid_document' });
      if (part[3] === 'delete-batch') (body as string[]).forEach((id) => index.docs.delete(id));
      else (body as SearchDocument[]).forEach((d) => index.docs.set(d.id, d));
      return this.task();
    }
    throw new Error(`Not supported: ${method} ${path}`);
  }

  private search(queries: Query[]) {
    this.queries.push(queries);
    return queries.map((query) => {
      const index = this.indexes.get(query.indexUid)!;
      const words = query.q.toLowerCase().split(/\s+/).filter(Boolean);
      const conditions = query.filter.map(condition);
      const found = [...index.docs.values()].filter((d) => {
        const text = [d.name, d.sku, ...d.terms, d.category_name, d.description].join(' ').toLowerCase();
        return words.every((w) => text.includes(w)) && conditions.every((c) => c(d as unknown as Record<string, unknown>));
      });
      const [field, direction] = (query.sort?.[0] ?? '').split(':') as [keyof SearchDocument, string];
      if (field) {
        found.sort((a, b) => {
          const [x, y] = [a[field], b[field]];
          if (x === null || y === null) return Number(x === null) - Number(y === null); // no value: last, as in Meilisearch
          return (x < y ? -1 : x > y ? 1 : 0) * (direction === 'asc' ? 1 : -1);
        });
      }
      const facetDistribution = Object.fromEntries(
        query.facets.map((f) => {
          const counts: Record<string, number> = {};
          for (const d of found) for (const v of valueAt(d as unknown as Record<string, unknown>, f)) counts[String(v)] = (counts[String(v)] ?? 0) + 1;
          return [f, counts];
        }),
      );
      const facetStats = Object.fromEntries(
        (['price', 'net_weight'] as const).flatMap((field) => {
          const numbers = query.facets.includes(field) ? found.flatMap((d) => d[field] ?? []) : [];
          return numbers.length ? [[field, { min: Math.min(...numbers), max: Math.max(...numbers) }]] : [];
        }),
      );
      const start = (query.page - 1) * query.hitsPerPage;
      return {
        indexUid: query.indexUid,
        hits: found.slice(start, start + query.hitsPerPage),
        totalHits: found.length,
        facetDistribution,
        facetStats,
      };
    });
  }
}
