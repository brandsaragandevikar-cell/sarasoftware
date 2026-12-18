import {
  GOLD_PURITIES,
  PRODUCT_TYPES,
  attributeSchema,
  normalizeMetal,
  normalizePurity,
  type AttributeDefinition,
} from '../search/product-facts.util';

/** What to do with a row whose SKU already exists. Always chosen by the person importing, never guessed. */
export const DUPLICATE_POLICIES = ['update', 'skip', 'reject'] as const;
export type DuplicatePolicy = (typeof DUPLICATE_POLICIES)[number];

export const SAMPLE_SKU = 'SAMPLE-001';
export const MAX_ROWS = 5000;

type Column = { key: string; header: string; aliases?: string[]; required?: boolean; help: string; sample: string | number };

/** Template columns. Aliases are the headers of the ERP export, so those sheets keep working. */
export const COLUMNS: Column[] = [
  { key: 'sku', header: 'SKU', required: true, help: 'Product code. Finds the existing product when updating.', sample: SAMPLE_SKU },
  { key: 'name', header: 'Name', required: true, help: 'Name shown to customers.', sample: 'Gold Flower Ring' },
  { key: 'slug', header: 'Slug', help: 'Web address, small letters and dashes. Leave empty to create it. Never changes for existing products.', sample: '' },
  { key: 'description', header: 'Description', help: 'Full description.', sample: 'Handcrafted 22K gold ring with a flower motif.' },
  { key: 'short_description', header: 'Short Description', aliases: ['short_description'], help: 'One line.', sample: '22K gold flower ring' },
  { key: 'keywords', header: 'Keywords', help: 'Extra search words, separated by commas.', sample: 'floral, daily wear' },
  { key: 'category', header: 'Category', help: 'A category from the "Allowed values" sheet.', sample: 'Rings' },
  { key: 'subcategory', header: 'Subcategory', help: 'Optional. Must belong to the category.', sample: '' },
  { key: 'collection', header: 'Collection', help: 'Optional. An existing collection.', sample: '' },
  { key: 'brand', header: 'Brand', help: 'Optional.', sample: '' },
  { key: 'metal', header: 'Metal', aliases: ['materials', 'metal/materials'], help: 'Gold, Silver, Platinum or Diamond. Several: "Gold, Diamond".', sample: 'Gold' },
  { key: 'primary_metal', header: 'Primary Metal', help: 'Only needed when Metal lists more than one.', sample: '' },
  { key: 'purity', header: 'Purity', help: 'Gold: 24K, 22K, 20K, 18K, 14K, 9K. Silver: 92.5 or 999. Platinum: 950.', sample: '22K' },
  { key: 'product_type', header: 'Product Type', help: PRODUCT_TYPES.join(', '), sample: 'JEWELLERY' },
  { key: 'is_coin', header: 'Is Coin', help: 'Yes or No. Coins stay out of the metal and purity filters.', sample: 'No' },
  { key: 'status', header: 'Status', help: 'ACTIVE (shown), DRAFT or INACTIVE. New products without a status are ACTIVE.', sample: 'DRAFT' },
  { key: 'is_featured', header: 'Featured', help: 'Yes or No.', sample: 'No' },
  { key: 'branches', header: 'Available At', help: 'Branch codes where it is in stock, separated by commas.', sample: '' },
  { key: 'gross_weight', header: 'Gross Weight (g)', aliases: ['gross wt', 'gross weight'], help: 'Grams.', sample: 5.2 },
  { key: 'net_weight', header: 'Net Weight (g)', aliases: ['net wt', 'net weight', 'net metal weight'], help: 'Grams of metal. Not above the gross weight.', sample: 5 },
  { key: 'diamond_weight', header: 'Diamond Weight (ct)', aliases: ['di. wt', 'diamond weight'], help: 'Carat.', sample: '' },
  {
    key: 'making_charge',
    header: 'Making Charge %',
    help: 'With metal, purity and net weight, the price follows the Live Rates. Leave empty for "Price on request".',
    sample: '',
  },
  { key: 'image_url', header: 'Image URL', aliases: ['image', 'image reference', 'image_url'], help: 'https://... or /uploads/... Or put photos in a ZIP, named by SKU.', sample: '' },
];
const ATTRIBUTE_PREFIX = 'attribute:';

export interface ImportCategory {
  id: string;
  name: string;
  slug: string;
  parent_id: string | null;
  attribute_schema?: unknown;
}
export interface ImportContext {
  categories: ImportCategory[];
  collections: Array<{ id: string; name: string; slug: string }>;
  branches: Array<{ id: string; code: string; name: string }>;
  existing: Map<string, { id: string; category_id: string | null }>;
  /** Slugs in use -> SKU that uses it */
  slugs: Map<string, string>;
  /** "GOLD 20K" -> why no price can be calculated */
  missingRates?: Map<string, string>;
}

export interface PlannedProduct {
  fields: Record<string, unknown>;
  slug?: string;
  metadata: Record<string, unknown>;
  attributes?: Record<string, string>;
  branchIds?: string[];
  components?: Array<Record<string, unknown>>;
  imageUrl?: string;
}
export interface PlannedRow {
  /** Row number as shown in Excel */
  row: number;
  sku: string;
  name: string;
  action: 'create' | 'update' | 'skip' | 'error';
  errors: string[];
  warnings: string[];
  product?: PlannedProduct;
  existingId?: string;
}

const simple = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '');
/** "Earring" and "Earrings", "Necklace & Earrings" and "necklace-earring" are the same category. */
const loose = (v: string) => v.toLowerCase().replace(/&|\band\b/g, ' ').split(/[^a-z0-9]+/).filter(Boolean).map((w) => w.replace(/s$/, '')).join('');

export function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '');
}

/** Maps the sheet's headers to column keys. Unknown headers are kept with the product but not interpreted. */
export function readHeaders(headers: string[]) {
  const byHeader = new Map<string, string>();
  for (const c of COLUMNS) for (const name of [c.header, c.key, ...(c.aliases ?? [])]) byHeader.set(simple(name), c.key);
  const mapped = new Map<string, string>();
  const unknown: string[] = [];
  for (const h of headers) {
    const name = h.trim();
    if (name.toLowerCase().startsWith(ATTRIBUTE_PREFIX)) mapped.set(h, `${ATTRIBUTE_PREFIX}${name.slice(ATTRIBUTE_PREFIX.length).trim()}`);
    else if (byHeader.has(simple(name))) mapped.set(h, byHeader.get(simple(name))!);
    else unknown.push(name);
  }
  const found = new Set(mapped.values());
  const missing = COLUMNS.filter((c) => c.required && !found.has(c.key)).map((c) => c.header);
  return { mapped, unknown, missing };
}

function findByName<T extends { name: string; slug: string }>(list: T[], value: string): T | undefined {
  return (
    list.find((c) => c.slug === value.toLowerCase() || c.name.toLowerCase() === value.toLowerCase()) ??
    list.find((c) => loose(c.name) === loose(value) || loose(c.slug) === loose(value))
  );
}

const YES = ['yes', 'y', 'true', '1'];
const NO = ['no', 'n', 'false', '0'];

/** Checks every row and works out what would happen to it. Changes nothing. */
export function planImport(
  rows: Array<{ row: number; values: Record<string, unknown> }>,
  headers: Map<string, string>,
  ctx: ImportContext,
  policy: DuplicatePolicy,
): PlannedRow[] {
  const firstRowOf = new Map<string, number>();
  const usedSlugs = new Map(ctx.slugs);
  const planned: PlannedRow[] = [];

  for (const { row, values } of rows) {
    const cells = new Map<string, string>();
    const warnings: string[] = [];
    const errors: string[] = [];
    for (const [header, key] of headers) {
      const value = String(values[header] ?? '').trim();
      if (/^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!)$/i.test(value)) {
        warnings.push(`${header}: the cell holds the Excel error ${value} and was ignored`);
      } else if (value !== '' && !cells.has(key)) cells.set(key, value);
    }
    const get = (key: string) => cells.get(key);
    const sku = get('sku') ?? '';
    const name = (get('name') ?? '').replace(/\s+/g, ' ');
    if (sku === SAMPLE_SKU) continue;

    const result: PlannedRow = { row, sku, name, action: 'error', errors, warnings };
    planned.push(result);
    if (!sku) errors.push('SKU is missing');
    if (!name) errors.push('Name is missing');
    if (sku) {
      const earlier = firstRowOf.get(sku);
      if (earlier) errors.push(`SKU ${sku} is already used in row ${earlier} of this file`);
      else firstRowOf.set(sku, row);
    }
    const existing = ctx.existing.get(sku);
    if (existing && policy === 'reject') errors.push(`SKU ${sku} already exists`);
    if (existing && policy === 'skip' && errors.length === 0) {
      result.action = 'skip';
      result.existingId = existing.id;
      continue;
    }

    const number = (key: string, label: string, max: number) => {
      const raw = get(key);
      if (raw === undefined) return undefined;
      const n = Number(raw.replace(/,/g, ''));
      if (!Number.isFinite(n) || n < 0 || n > max) {
        errors.push(`${label} '${raw}' is not a valid number`);
        return undefined;
      }
      return n === 0 ? undefined : n; // the ERP export writes 0 for "not filled in"
    };
    const yesNo = (key: string, label: string) => {
      const raw = get(key)?.toLowerCase();
      if (raw === undefined) return undefined;
      if (YES.includes(raw)) return true;
      if (NO.includes(raw)) return false;
      errors.push(`${label} must be Yes or No, not '${raw}'`);
      return undefined;
    };

    // Category
    let category: ImportCategory | undefined;
    const categoryName = get('category');
    if (categoryName) {
      category = findByName(ctx.categories, categoryName);
      if (!category) errors.push(`Category '${categoryName}' does not exist. Create it in the CMS first or use a name from the template`);
    }
    const subName = get('subcategory');
    if (subName) {
      const sub = findByName(ctx.categories.filter((c) => c.parent_id), subName);
      if (!sub) errors.push(`Subcategory '${subName}' does not exist`);
      else if (category && sub.parent_id !== category.id) errors.push(`Subcategory '${subName}' does not belong to '${category.name}'`);
      else category = sub;
    }
    if (!category && !categoryName && !existing) warnings.push('No category: the product will not appear in any category page');

    let collectionId: string | undefined;
    const collectionName = get('collection');
    if (collectionName) {
      collectionId = findByName(ctx.collections, collectionName)?.id;
      if (!collectionId) errors.push(`Collection '${collectionName}' does not exist`);
    }

    // Metal and purity
    const metals: string[] = [];
    for (const part of (get('metal') ?? '').split(/[,/+&]/).map((s) => s.trim()).filter(Boolean)) {
      const metal = normalizeMetal(part);
      if (metal) metals.push(metal);
      else errors.push(`Metal '${part}' is not Gold, Silver, Platinum or Diamond`);
    }
    const primaryRaw = get('primary_metal');
    const primary = primaryRaw ? normalizeMetal(primaryRaw) : (metals.find((m) => m !== 'DIAMOND') ?? null);
    if (primaryRaw && !primary) errors.push(`Primary Metal '${primaryRaw}' is not Gold, Silver, Platinum or Diamond`);
    const purityRaw = get('purity');
    const purity = normalizePurity(purityRaw);
    if (purity) {
      const allowed: Record<string, readonly string[]> = { GOLD: GOLD_PURITIES, SILVER: ['92.5', '999'], PLATINUM: ['950'] };
      const options = primary ? allowed[primary] : undefined;
      if (!primary) errors.push(`Purity '${purityRaw}' needs a Metal`);
      else if (!options) errors.push(`Purity '${purityRaw}' cannot be used with ${primary.toLowerCase()} as the primary metal`);
      else if (!options.includes(purity)) errors.push(`Purity '${purityRaw}' is not valid for ${primary.toLowerCase()} (use ${options.join(', ')})`);
    } else if (primary === 'GOLD') warnings.push('Gold without a purity will not appear in the purity filter');

    // Type, status
    const isCoin = yesNo('is_coin', 'Is Coin');
    const isFeatured = yesNo('is_featured', 'Featured');
    let productType = get('product_type')?.toUpperCase();
    if (productType && !(PRODUCT_TYPES as readonly string[]).includes(productType)) {
      errors.push(`Product Type '${get('product_type')}' is not one of ${PRODUCT_TYPES.join(', ')}`);
    }
    if (isCoin === true && productType && productType !== 'COIN') errors.push(`Is Coin is Yes but Product Type is ${productType}`);
    if (isCoin === false && productType === 'COIN') errors.push('Is Coin is No but Product Type is COIN');
    if (isCoin) productType = 'COIN';
    const status = get('status')?.toUpperCase();
    if (status && !['ACTIVE', 'DRAFT', 'INACTIVE'].includes(status)) errors.push(`Status '${get('status')}' is not ACTIVE, DRAFT or INACTIVE`);

    // Weights
    const gross = number('gross_weight', 'Gross Weight', 100_000);
    const net = number('net_weight', 'Net Weight', 100_000);
    const diamond = number('diamond_weight', 'Diamond Weight', 10_000);
    const making = number('making_charge', 'Making Charge %', 100);
    if (gross !== undefined && net !== undefined && net > gross) errors.push(`Net Weight ${net} is higher than Gross Weight ${gross}`);

    // Branches: codes from the template, or the counter name of the ERP export
    let branchIds: string[] | undefined;
    if (get('branches')) {
      branchIds = [];
      for (const code of get('branches')!.split(',').map((s) => s.trim()).filter(Boolean)) {
        const branch = ctx.branches.find((b) => b.code.toLowerCase() === code.toLowerCase() || b.name.toLowerCase() === code.toLowerCase());
        if (branch) branchIds.push(branch.id);
        else errors.push(`Branch '${code}' does not exist`);
      }
    } else {
      const counter = String(values['Cntr Name'] ?? '').toUpperCase();
      const part = counter.includes('VRUNDAVAN') ? 'Waghodia' : counter.includes('SILVER') ? 'SILVER SECTION' : counter.includes('DBG') ? 'Gold Section' : null;
      const branch = part ? ctx.branches.find((b) => b.name.toLowerCase().includes(part.toLowerCase())) : undefined;
      if (branch) branchIds = [branch.id];
    }

    // Category attributes: columns named "Attribute: Ring size"
    const attributes: Record<string, string> = {};
    const own = category ?? ctx.categories.find((c) => c.id === existing?.category_id);
    const schema: AttributeDefinition[] = attributeSchema(own?.attribute_schema);
    for (const [key, value] of cells) {
      if (!key.startsWith(ATTRIBUTE_PREFIX)) continue;
      const wanted = key.slice(ATTRIBUTE_PREFIX.length);
      const def = schema.find((a) => simple(a.key) === simple(wanted) || simple(a.label) === simple(wanted));
      if (!def) errors.push(`'${wanted}' is not a filter attribute of ${own ? `the category '${own.name}'` : 'this product (no category)'}`);
      else if (value.length > 80) errors.push(`${def.label} is too long`);
      else attributes[def.key] = value;
    }

    const imageUrl = get('image_url');
    if (imageUrl && !/^(https?:\/\/\S+|\/uploads\/\S+)$/i.test(imageUrl)) errors.push(`Image URL '${imageUrl}' must start with https:// or /uploads/`);
    if (Object.entries(values).some(([h, v]) => /^price\b/i.test(h.trim()) && String(v ?? '').trim())) {
      warnings.push('The price column is not used: prices come from the Live Rates');
    }

    // Web address: kept for existing products (old links must keep working), made safe and unique for new ones
    let slug: string | undefined;
    if (!existing && sku && name) {
      const asked = get('slug') ? toSlug(get('slug')!) : '';
      slug = asked || toSlug(name);
      if (!slug || usedSlugs.has(slug)) slug = [toSlug(name), toSlug(sku)].filter(Boolean).join('-');
      if (!slug || usedSlugs.has(slug)) errors.push(`The web address '${slug}' is already used by SKU ${usedSlugs.get(slug)}`);
      else if (asked && slug !== asked) warnings.push(`The web address '${asked}' is taken; '${slug}' is used instead`);
    }

    // A calculated price needs every part. With diamonds it would leave out their value, so it stays on request
    let components: PlannedProduct['components'];
    if (making !== undefined) {
      const material = primary ?? undefined;
      const missingRate = material && purity ? ctx.missingRates?.get(`${material} ${purity}`) : undefined;
      if (!material || !purity || net === undefined) warnings.push('Making Charge % also needs Metal, Purity and Net Weight; the price stays on request');
      else if (diamond !== undefined || metals.includes('DIAMOND')) {
        warnings.push('Diamond products are priced in the CMS (Pricing Components); the price stays on request');
      } else if (missingRate) errors.push(missingRate);
      else {
        components = [
          { component_type: 'METAL', material, purity, weight: net, weight_unit: 'GM', rate_source: `${material}_${purity}` },
          { component_type: 'MAKING', material, purity, weight: net, weight_unit: 'GM', percentage_charge: making },
        ];
      }
    }

    if (errors.length > 0) continue;
    if (slug) usedSlugs.set(slug, sku);
    result.action = existing ? 'update' : 'create';
    result.existingId = existing?.id;

    // Only filled-in cells are written, so an update never blanks existing details
    const fields: Record<string, unknown> = { name };
    const set = (key: string, value: unknown) => {
      if (value !== undefined && value !== null && value !== '') fields[key] = value;
    };
    set('description', get('description'));
    set('short_description', get('short_description'));
    set('keywords', get('keywords')?.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 30));
    set('category_id', category?.id);
    set('collection_id', collectionId);
    set('brand', get('brand'));
    set('product_type', productType);
    set('status', status);
    set('is_featured', isFeatured);
    set('gross_weight', gross);
    set('net_weight', net);

    const metadata: Record<string, unknown> = {};
    for (const [header, value] of Object.entries(values)) if (String(value ?? '').trim() !== '') metadata[header.trim()] = value;
    // Read by productFacts() whatever the sheet's own headers were
    if (metals.length) metadata['Metal'] = metals.join(', ');
    if (primaryRaw && primary) metadata['Primary Metal'] = primary;
    if (purity) metadata['Purity'] = purity;
    if (diamond !== undefined) metadata['Diamond Weight (ct)'] = diamond;

    result.product = {
      fields,
      slug,
      metadata,
      ...(Object.keys(attributes).length ? { attributes } : {}),
      branchIds,
      components,
      imageUrl,
    };
  }
  return planned;
}

/** Which product a photo belongs to: "GDR-39_1.JPG" -> SKU GDR-39, and never GDR-391 or GDR-3. */
export function matchImagesToSkus(imageNames: string[], skus: string[]): { bySku: Map<string, string[]>; unmatched: string[] } {
  const known = new Map(skus.map((s) => [simple(s), s]));
  const bySku = new Map<string, string[]>();
  const unmatched: string[] = [];
  for (const image of imageNames) {
    const base = image.replace(/\.[a-z0-9]+$/i, '');
    const withoutNumber = base.replace(/[\s_(-]+\d{1,2}\)?([\s_-]?[a-z])?$/i, '');
    const sku = (withoutNumber !== base && known.get(simple(withoutNumber))) || known.get(simple(base));
    if (!sku) unmatched.push(image);
    else bySku.set(sku, [...(bySku.get(sku) ?? []), image].sort((a, b) => a.localeCompare(b, 'en', { numeric: true })));
  }
  return { bySku, unmatched };
}
