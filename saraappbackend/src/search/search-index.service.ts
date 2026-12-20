import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown, Optional } from '@nestjs/common';
import { Prisma, Status } from '@prisma/client';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { ProductPriceHistoryService } from '../pricing-engine/product-price-history.service';
import { PrismaService } from '../prisma/prisma.service';
import { WebsiteRevalidator } from '../website/website-revalidator.service';
import { MeilisearchEngine } from './meilisearch.engine';
import { toSearchDocument, type ProductForIndex, type SearchDocument } from './search.types';

const POLL_MS = 5_000;
const BATCH = 500;
/** After this many failures an entry waits for a manual retry (CMS/API), so one bad entry cannot block the queue. */
export const MAX_ATTEMPTS = 10;
const MAX_BACKOFF_MS = 5 * 60_000;
const DOCUMENT_CACHE_MS = 60_000;

/** What customers may see. Drafts, inactive and deleted products never reach the index. */
export const VISIBLE_PRODUCT = { status: Status.ACTIVE, is_deleted: false } satisfies Prisma.ProductWhereInput;

const PRODUCT_INCLUDE = {
  category: { select: { id: true, slug: true, name: true, parent_id: true, attribute_schema: true } },
  collection: { select: { id: true, slug: true, name: true } },
  images: { orderBy: { sort_order: 'asc' } },
  components: true,
  branches: { include: { branch: { select: { status: true } } } },
  jewelleryPieces: {
    select: {
      material: true,
      purity: true,
      gross_weight_gm: true,
      net_gold_weight_gm: true,
      actual_gross_weight_gm: true,
      actual_net_weight_gm: true,
      actual_stone_weight_gm: true,
      stone_weight_gm: true,
      diamond_weight_ct: true,
      huid: true,
      current_status: true,
    },
  },
} satisfies Prisma.ProductInclude;

/**
 * Keeps search in step with the database. Database triggers put every changed product in "SearchOutbox"
 * (whoever changed it: CMS, import, billing or a script); this worker sends the changes to Meilisearch and
 * then clears them, so a change is never lost while Meilisearch or this server is down.
 */
@Injectable()
export class SearchIndexService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(SearchIndexService.name);
  readonly engine = this.createEngine();
  /** False until the Meilisearch index holds the catalogue; customers get database search meanwhile. */
  ready = false;
  private timer: NodeJS.Timeout | null = null;
  private running: Promise<unknown> | null = null;
  private failures = 0;
  private pausedUntil = 0;
  private cache: { documents: Promise<SearchDocument[]>; at: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingEngineService,
    @Optional() private readonly website?: WebsiteRevalidator,
    @Optional() private readonly productPrices?: ProductPriceHistoryService,
  ) {}

  private createEngine(): MeilisearchEngine | null {
    const host = process.env.MEILISEARCH_HOST?.trim();
    if (!host) return null;
    return new MeilisearchEngine(host, process.env.MEILISEARCH_API_KEY || undefined, process.env.MEILISEARCH_INDEX || 'products');
  }

  onApplicationBootstrap() {
    if (process.env.SEARCH_WORKER === 'off') return;
    if (!this.engine) this.logger.log('MEILISEARCH_HOST is not set: product search uses the database');
    this.schedule(500);
  }

  async onApplicationShutdown() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.running?.catch(() => undefined);
  }

  private schedule(delay: number) {
    this.timer = setTimeout(() => {
      void this.tick().finally(() => {
        if (this.timer) this.schedule(POLL_MS);
      });
    }, delay);
    this.timer.unref();
  }

  private async tick() {
    if (Date.now() < this.pausedUntil) return;
    try {
      await this.exclusive(async () => {
        if (this.engine && !this.ready) {
          if (await this.engine.count()) this.ready = true;
          else await this.rebuildIndex();
        }
        while ((await this.processBatch()) === BATCH);
      });
      this.failures = 0;
    } catch (err) {
      this.failures++;
      this.pausedUntil = Date.now() + Math.min(MAX_BACKOFF_MS, POLL_MS * 2 ** this.failures);
      this.logger.warn(`Search update failed, will retry: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  /** Rebuilds and queue updates must not overlap: an update written to the old index would be lost in the switch. */
  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    while (this.running) await this.running.catch(() => undefined);
    const run = work();
    this.running = run;
    try {
      return await run;
    } finally {
      this.running = null;
    }
  }

  /** Sends one batch of queued changes to the index. Returns the number of entries handled. */
  async processBatch(): Promise<number> {
    const entries = await this.prisma.searchOutbox.findMany({
      where: { attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { id: 'asc' },
      take: BATCH,
    });
    if (entries.length === 0) return 0;
    const ids = entries.map((e) => e.id);
    this.cache = null;
    // Saves price history for changes made outside the rates and rules screens (products, imports, billing settings)
    const changed = entries.map((e) => e.product_id);
    const all = changed.includes(null);
    await this.productPrices
      ?.record(all ? undefined : [...new Set(changed as string[])])
      .catch((err: unknown) => this.logger.warn(`Price history was not saved: ${err instanceof Error ? err.message : String(err)}`));

    if (this.engine) {
      try {
        if (entries.some((e) => e.product_id === null)) {
          await this.rebuildIndex();
        } else {
          const products = [...new Set(entries.map((e) => e.product_id!))];
          const documents = await this.loadDocuments({ id: { in: products } });
          const visible = new Set(documents.map((d) => d.id));
          await this.engine.upsert(documents);
          await this.engine.remove(products.filter((id) => !visible.has(id)));
        }
      } catch (err) {
        const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        // Only a refused change counts as an attempt; while Meilisearch is down, entries simply wait
        const reachable = await this.engine.count().then(() => true, () => false);
        await this.prisma.searchOutbox.updateMany({
          where: { id: { in: ids } },
          data: { last_error: message, ...(reachable ? { attempts: { increment: 1 } } : {}) },
        });
        throw err;
      }
    }
    // Deleted only now, and only these entries: a change made meanwhile has its own entry
    await this.prisma.searchOutbox.deleteMany({ where: { id: { in: ids } } });
    void this.website?.refresh(['products', 'categories', 'collections']);
    return entries.length;
  }

  private async rebuildIndex(): Promise<number> {
    const documents = await this.loadDocuments();
    const indexed = await this.engine!.rebuild(documents);
    this.ready = true;
    this.logger.log(`Search index rebuilt with ${indexed} products`);
    return indexed;
  }

  /** Full rebuild on request (recovery, or after restoring a database backup). Safe to repeat. */
  async reindex(): Promise<{ engine: string; indexed: number }> {
    this.cache = null;
    if (!this.engine) return { engine: 'database', indexed: (await this.documents()).length };
    return { engine: 'meilisearch', indexed: await this.exclusive(() => this.rebuildIndex()) };
  }

  /** Gives entries that failed too often another chance. */
  async retryFailed(): Promise<{ queued: number }> {
    const { count } = await this.prisma.searchOutbox.updateMany({ where: { attempts: { gte: MAX_ATTEMPTS } }, data: { attempts: 0 } });
    this.pausedUntil = 0;
    return { queued: count };
  }

  async status() {
    const [pending, failed, lastFailed, visibleProducts] = await Promise.all([
      this.prisma.searchOutbox.count({ where: { attempts: { lt: MAX_ATTEMPTS } } }),
      this.prisma.searchOutbox.count({ where: { attempts: { gte: MAX_ATTEMPTS } } }),
      this.prisma.searchOutbox.findFirst({ where: { last_error: { not: null } }, orderBy: { id: 'desc' }, select: { last_error: true } }),
      this.prisma.product.count({ where: VISIBLE_PRODUCT }),
    ]);
    let indexed: number | null = null;
    let reachable = false;
    if (this.engine) {
      try {
        indexed = await this.engine.count();
        reachable = true;
      } catch {
        reachable = false;
      }
    }
    return {
      engine: this.engine ? 'meilisearch' : 'database',
      ready: this.engine ? this.ready && reachable : true,
      indexed_products: indexed,
      visible_products: visibleProducts,
      pending_changes: pending,
      failed_changes: failed,
      last_error: lastFailed?.last_error ?? null,
    };
  }

  /** Every visible product, for database search. Cached briefly; cleared as soon as the worker sees a change. */
  documents(): Promise<SearchDocument[]> {
    if (!this.cache || Date.now() - this.cache.at > DOCUMENT_CACHE_MS) {
      const documents = this.loadDocuments();
      const entry = { documents, at: Date.now() };
      this.cache = entry;
      documents.catch(() => {
        if (this.cache === entry) this.cache = null;
      });
    }
    return this.cache.documents;
  }

  async loadDocuments(where: Prisma.ProductWhereInput = {}): Promise<SearchDocument[]> {
    const products = await this.prisma.product.findMany({ where: { AND: [VISIBLE_PRODUCT, where] }, include: PRODUCT_INCLUDE });
    const priced = await this.pricing.enrichProductsWithPricing(products);
    return priced.map((p) => toSearchDocument(p as unknown as ProductForIndex));
  }
}
