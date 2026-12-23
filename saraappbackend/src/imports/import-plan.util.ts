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
export const DIAMOND_QUALITIES = ['VVS-EF', 'VS-GH', 'SI-IJ'];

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
    help: 'Percent of the metal value. With metal, purity and net weight, the price follows the Live Rates. 0 = no making charge.',
    sample: '',
  },
  { key: 'making_per_gram', header: 'Making Rs per gram', help: 'Making charge for each gram of net weight.', sample: '' },
  { key: 'making_fixed', header: 'Making Fixed Rs', help: 'Making charge as one amount.', sample: '' },
  { key: 'diamond_quality', header: 'Diamond Quality', help: 'VVS-EF, VS-GH or SI-IJ. Empty = the Standard diamond rate.', sample: '' },
  { key: 'stone_charge', header: 'Stone Charge Rs', help: 'Value of the stones as one amount.', sample: '' },
  { key: 'other_charge', header: 'Other Charge Rs', help: 'Any other charge as one amount.', sample: '' },
  { key: 'image_url', header: 'Image URL', aliases: ['image', 'image reference', 'image_url'], help: 'https://... or /uploads/... Or put photos in a ZIP, named by SKU.', sample: '' },
];
export const ATTRIBUTE_PREFIX = 'attribute:';

/** Extra columns of the "all products" Excel. They are read when that file comes back, never stored with a product. */
export const SHEET_COLUMNS = {
  action: 'Action',
  current_price: 'Current Price',
  photos: 'Number of Photos',
  last_changed: 'Last Changed',
  product_id: 'Product ID',
} as const;

/** Cells that decide the price: a change in one of them rebuilds the price details. */
export const PRICE_KEYS = [
  'metal', 'primary_metal', 'purity', 'net_weight', 'diamond_weight', 'diamond_quality',
  'making_charge', 'making_per_gram', 'making_fixed', 'stone_charge', 'other_charge',
];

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
  /** Hidden products (is_deleted) still own their SKU; importing that SKU again brings them back */
  existing: Map<string, { id: string; category_id: string | null; is_deleted?: boolean }>;
  /** Slugs in use -> SKU that uses it */
  slugs: Map<string, string>;
  /** "GOLD 20K" or "DIAMOND VS-GH" -> why no price can be calculated */
  missingRates?: Map<string, string>;
  /** "name|metal|purity|net weight" of the products on sale -> SKU, to notice the same item under another SKU */
  lookalikes?: Map<string, string>;
}

export interface PlannedProduct {
  fields: Record<string, unknown>;
  slug?: string;
  metadata: Record<string, unknown>;
  attributes?: Record<string, string>;
  branchIds?: string[];
  components?: Array<Record<string, unknown>>;
  imageUrl?: string;
  /** Website photo links, the main one first (product Excel of Edit existing products) */
  images?: string[];
  /** Recommended products (product Excel of Edit existing products) */
  recommendedIds?: string[];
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
  /** The SKU belongs to a deleted product, which is brought back */
  restores?: boolean;
}

export const simple = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '');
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
  for (const [key, header] of Object.entries(SHEET_COLUMNS)) byHeader.set(simple(header), key);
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

export function findByName<T extends { name: string; slug: string }>(list: T[], value: string): T | undefined {
  return (
    list.find((c) => c.slug === value.toLowerCase() || c.name.toLowerCase() === value.toLowerCase()) ??
    list.find((c) => loose(c.name) === loose(value) || loose(c.slug) === loose(value))
  );
}

const YES = ['yes', 'y', 'true', '1'];
const NO = ['no', 'n', 'false', '0'];

type Values = Record<string, unknown>;
export type Cells = Map<string, string>;

/** The filled-in cells of a row, by column key. Excel error cells are left out with a warning. */
export function readCells(values: Values, headers: Map<string, string>) {
  const cells: Cells = new Map();
  const warnings: string[] = [];
  for (const [header, key] of headers) {
    const value = String(values[header] ?? '').trim();
    if (/^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!)$/i.test(value)) {
      warnings.push(`${header}: the cell holds the Excel error ${value} and was ignored`);
    } else if (value !== '' && !cells.has(key)) cells.set(key, value);
  }
  return { cells, warnings };
}

/** Same name, metal, purity and weight: probably the same item. Null when there is no weight to compare. */
export function lookalikeKey(name: string, metal: string | null | undefined, purity: string | null | undefined, net: number | null | undefined) {
  return net ? `${simple(name)}|${metal ?? ''}|${purity ?? ''}|${net}` : null;
}

/** A problem, and the columns it is about: an update is only stopped by problems in the columns it changes. */
export type Issue = { message: string; keys: string[] };

/** Checks the cells of one product and turns them into what is saved. */
export function checkCells(cells: Cells, ctx: ImportContext, existing?: { category_id: string | null }, counterName?: unknown) {
  const issues: Issue[] = [];
  const warnings: string[] = [];
  const fail = (message: string, ...keys: string[]) => void issues.push({ message, keys });
  const get = (key: string) => cells.get(key);

  const number = (key: string, label: string, max: number, zeroIsValue = false) => {
    const raw = get(key);
    if (raw === undefined) return undefined;
    const n = Number(raw.replace(/[,₹]/g, ''));
    if (!Number.isFinite(n) || n < 0 || n > max) {
      fail(`${label} '${raw}' is not a valid number`, key);
      return undefined;
    }
    return n === 0 && !zeroIsValue ? undefined : n; // the ERP export writes 0 for "not filled in"
  };
  const yesNo = (key: string, label: string) => {
    const raw = get(key)?.toLowerCase();
    if (raw === undefined) return undefined;
    if (YES.includes(raw)) return true;
    if (NO.includes(raw)) return false;
    fail(`${label} must be Yes or No, not '${raw}'`, key);
    return undefined;
  };

  // Category
  let category: ImportCategory | undefined;
  const categoryName = get('category');
  if (categoryName) {
    category = findByName(ctx.categories, categoryName);
    if (!category) fail(`Category '${categoryName}' does not exist. Create it in the CMS first or use a name from the template`, 'category');
  }
  const subName = get('subcategory');
  if (subName) {
    const children = ctx.categories.filter((c) => c.parent_id);
    const sub = (category && findByName(children.filter((c) => c.parent_id === category!.id), subName)) ?? findByName(children, subName);
    if (!sub) fail(`Subcategory '${subName}' does not exist`, 'subcategory');
    else if (category && sub.parent_id !== category.id) fail(`Subcategory '${subName}' does not belong to '${category.name}'`, 'category', 'subcategory');
    else category = sub;
  }
  if (!category && !categoryName && !existing) warnings.push('No category: the product will not appear in any category page');

  let collectionId: string | undefined;
  const collectionName = get('collection');
  if (collectionName) {
    collectionId = findByName(ctx.collections, collectionName)?.id;
    if (!collectionId) fail(`Collection '${collectionName}' does not exist`, 'collection');
  }

  // Metal and purity
  const metals: string[] = [];
  for (const part of (get('metal') ?? '').split(/[,/+&]/).map((s) => s.trim()).filter(Boolean)) {
    const metal = normalizeMetal(part);
    if (metal) metals.push(metal);
    else fail(`Metal '${part}' is not Gold, Silver, Platinum or Diamond`, 'metal');
  }
  const primaryRaw = get('primary_metal');
  const primary = primaryRaw ? normalizeMetal(primaryRaw) : (metals.find((m) => m !== 'DIAMOND') ?? null);
  if (primaryRaw && !primary) fail(`Primary Metal '${primaryRaw}' is not Gold, Silver, Platinum or Diamond`, 'primary_metal');
  const purityRaw = get('purity');
  const purity = normalizePurity(purityRaw);
  if (purity) {
    const allowed: Record<string, readonly string[]> = { GOLD: GOLD_PURITIES, SILVER: ['92.5', '999'], PLATINUM: ['950'] };
    const options = primary ? allowed[primary] : undefined;
    const about = ['purity', 'metal', 'primary_metal'];
    if (!primary) fail(`Purity '${purityRaw}' needs a Metal`, ...about);
    else if (!options) fail(`Purity '${purityRaw}' cannot be used with ${primary.toLowerCase()} as the primary metal`, ...about);
    else if (!options.includes(purity)) fail(`Purity '${purityRaw}' is not valid for ${primary.toLowerCase()} (use ${options.join(', ')})`, ...about);
  } else if (primary === 'GOLD') warnings.push('Gold without a purity will not appear in the purity filter');

  // Type, status
  const isCoin = yesNo('is_coin', 'Is Coin');
  const isFeatured = yesNo('is_featured', 'Featured');
  let productType = get('product_type')?.toUpperCase();
  if (productType && !(PRODUCT_TYPES as readonly string[]).includes(productType)) {
    fail(`Product Type '${get('product_type')}' is not one of ${PRODUCT_TYPES.join(', ')}`, 'product_type');
  }
  if (isCoin === true && productType && productType !== 'COIN') fail(`Is Coin is Yes but Product Type is ${productType}`, 'is_coin', 'product_type');
  if (isCoin === false && productType === 'COIN') fail('Is Coin is No but Product Type is COIN', 'is_coin', 'product_type');
  if (isCoin) productType = 'COIN';
  const status = get('status')?.toUpperCase();
  if (status && !['ACTIVE', 'DRAFT', 'INACTIVE'].includes(status)) fail(`Status '${get('status')}' is not ACTIVE, DRAFT or INACTIVE`, 'status');

  // Weights
  const gross = number('gross_weight', 'Gross Weight', 100_000);
  const net = number('net_weight', 'Net Weight', 100_000);
  const diamond = number('diamond_weight', 'Diamond Weight', 10_000);
  if (gross !== undefined && net !== undefined && net > gross) fail(`Net Weight ${net} is higher than Gross Weight ${gross}`, 'gross_weight', 'net_weight');

  // Branches: codes from the template, or the counter name of the ERP export
  let branchIds: string[] | undefined;
  if (get('branches')) {
    branchIds = [];
    for (const code of get('branches')!.split(',').map((s) => s.trim()).filter(Boolean)) {
      const branch = ctx.branches.find((b) => b.code.toLowerCase() === code.toLowerCase() || b.name.toLowerCase() === code.toLowerCase());
      if (branch) branchIds.push(branch.id);
      else fail(`Branch '${code}' does not exist`, 'branches');
    }
    branchIds = [...new Set(branchIds)];
  } else {
    const counter = String(counterName ?? '').toUpperCase();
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
    if (!def) fail(`'${wanted}' is not a filter attribute of ${own ? `the category '${own.name}'` : 'this product (no category)'}`, key);
    else if (value.length > 80) fail(`${def.label} is too long`, key);
    else attributes[def.key] = value;
  }

  const imageUrl = get('image_url');
  if (imageUrl && !/^(https?:\/\/\S+|\/uploads\/\S+)$/i.test(imageUrl)) fail(`Image URL '${imageUrl}' must start with https:// or /uploads/`, 'image_url');

  // Price details. A price needs every part, so it stays on request until all of them are known
  const making = number('making_charge', 'Making Charge %', 100, true);
  const perGram = number('making_per_gram', 'Making Rs per gram', 1_000_000, true);
  const fixed = number('making_fixed', 'Making Fixed Rs', 100_000_000, true);
  const stone = number('stone_charge', 'Stone Charge Rs', 1_000_000_000);
  const other = number('other_charge', 'Other Charge Rs', 1_000_000_000);
  const quality = get('diamond_quality')?.toUpperCase();
  const standard = !quality || quality === 'STANDARD';
  if (!standard && !DIAMOND_QUALITIES.includes(quality)) fail(`Diamond Quality '${get('diamond_quality')}' is not one of ${DIAMOND_QUALITIES.join(', ')}`, 'diamond_quality');

  let components: PlannedProduct['components'];
  const hasMaking = making !== undefined || perGram !== undefined || fixed !== undefined;
  if (hasMaking || stone !== undefined || other !== undefined || quality) {
    const material = primary ?? undefined;
    const metalRate = ctx.missingRates?.get(`${material} ${purity}`);
    const diamondRate = diamond !== undefined ? ctx.missingRates?.get(`DIAMOND ${standard ? 'STANDARD' : quality}`) : undefined;
    if (!material || material === 'DIAMOND' || !purity || net === undefined) {
      warnings.push('A price also needs Metal, Purity and Net Weight; the price stays on request');
    } else if (diamond === undefined && metals.includes('DIAMOND')) {
      warnings.push('A price also needs the Diamond Weight; the price stays on request');
    } else if (metalRate) fail(metalRate, ...PRICE_KEYS);
    else {
      if (diamondRate) warnings.push(`${diamondRate} Until then the price stays on request.`);
      const part = { material, purity, weight: net, weight_unit: 'GM' };
      components = [
        { component_type: 'METAL', ...part, rate_source: `${material}_${purity}` },
        ...(hasMaking
          ? [{ component_type: 'MAKING', ...part, percentage_charge: making ?? 0, fixed_charge: fixed ?? 0, per_gram_charge: perGram ?? null }]
          : []),
        ...(diamond !== undefined
          ? [{ component_type: 'DIAMOND', material: 'DIAMOND', purity: standard ? null : quality, weight: diamond, weight_unit: 'CT', rate_source: 'DIAMOND' }]
          : []),
        ...(stone !== undefined ? [{ component_type: 'STONE', fixed_charge: stone }] : []),
        ...(other !== undefined ? [{ component_type: 'OTHER', fixed_charge: other }] : []),
      ];
    }
  }

  return {
    issues,
    warnings,
    category,
    collectionId,
    metals,
    primary,
    purity,
    productType,
    status,
    isFeatured,
    gross,
    net,
    diamond,
    branchIds,
    attributes,
    imageUrl,
    components,
    keywords: get('keywords')?.split(',').map((k) => k.trim()).filter(Boolean).slice(0, 30),
  };
}
export type CheckedCells = ReturnType<typeof checkCells>;

/** Web address for a new product: safe, unique, and from the sheet when it is free. */
export function newSlug(asked: string | undefined, name: string, sku: string, usedSlugs: Map<string, string>) {
  const wanted = asked ? toSlug(asked) : '';
  let slug = wanted || toSlug(name);
  if (!slug || usedSlugs.has(slug)) slug = [toSlug(name), toSlug(sku)].filter(Boolean).join('-');
  if (!slug || usedSlugs.has(slug)) return { slug, error: `The web address '${slug}' is already used by SKU ${usedSlugs.get(slug)}` };
  return { slug, warning: wanted && slug !== wanted ? `The web address '${wanted}' is taken; '${slug}' is used instead` : undefined };
}

/** Everything of a new product (or of a row that updates a whole product). Only filled-in cells are written. */
export function toPlannedProduct(cells: Cells, checked: CheckedCells, values: Values, headers: Map<string, string>, slug?: string): PlannedProduct {
  const fields: Record<string, unknown> = { name: cells.get('name')!.replace(/\s+/g, ' ') };
  const set = (key: string, value: unknown) => {
    if (value !== undefined && value !== null && value !== '') fields[key] = value;
  };
  set('description', cells.get('description'));
  set('short_description', cells.get('short_description'));
  set('keywords', checked.keywords);
  set('category_id', checked.category?.id);
  set('collection_id', checked.collectionId);
  set('brand', cells.get('brand'));
  set('product_type', checked.productType);
  set('status', checked.status);
  set('is_featured', checked.isFeatured);
  set('gross_weight', checked.gross);
  set('net_weight', checked.net);

  const metadata: Record<string, unknown> = {};
  for (const [header, value] of Object.entries(values)) {
    if (String(value ?? '').trim() !== '' && !((headers.get(header) ?? '') in SHEET_COLUMNS)) metadata[header.trim()] = value;
  }
  // Read by productFacts() whatever the sheet's own headers were
  if (checked.metals.length) metadata['Metal'] = checked.metals.join(', ');
  if (cells.get('primary_metal') && checked.primary) metadata['Primary Metal'] = checked.primary;
  if (checked.purity) metadata['Purity'] = checked.purity;
  if (checked.diamond !== undefined) metadata['Diamond Weight (ct)'] = checked.diamond;

  return {
    fields,
    slug,
    metadata,
    ...(Object.keys(checked.attributes).length ? { attributes: checked.attributes } : {}),
    branchIds: checked.branchIds,
    components: checked.components,
    imageUrl: checked.imageUrl,
  };
}

/** Checks every row and works out what would happen to it. Changes nothing. */
export function planImport(
  rows: Array<{ row: number; values: Values }>,
  headers: Map<string, string>,
  ctx: ImportContext,
  policy: DuplicatePolicy,
): PlannedRow[] {
  const firstRowOf = new Map<string, number>();
  const usedSlugs = new Map(ctx.slugs);
  const lookalikes = new Map(ctx.lookalikes);
  const planned: PlannedRow[] = [];

  for (const { row, values } of rows) {
    const { cells, warnings } = readCells(values, headers);
    const errors: string[] = [];
    const sku = cells.get('sku') ?? '';
    const name = (cells.get('name') ?? '').replace(/\s+/g, ' ');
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
    const owner = ctx.existing.get(sku);
    const existing = owner?.is_deleted ? undefined : owner;
    if (existing && policy === 'reject') errors.push(`SKU ${sku} already exists`);
    if (existing && policy === 'skip' && errors.length === 0) {
      result.action = 'skip';
      result.existingId = existing.id;
      continue;
    }

    const checked = checkCells(cells, ctx, existing, values['Cntr Name']);
    errors.push(...checked.issues.map((i) => i.message));
    warnings.push(...checked.warnings);
    if (Object.entries(values).some(([h, v]) => /^price\b/i.test(h.trim()) && String(v ?? '').trim())) {
      warnings.push('The price column is not used: prices come from the Live Rates');
    }

    // Web address: kept for existing products (old links must keep working), made safe and unique for new ones
    let slug: string | undefined;
    if (!owner && sku && name) {
      const made = newSlug(cells.get('slug'), name, sku, usedSlugs);
      slug = made.slug;
      if (made.error) errors.push(made.error);
      else if (made.warning) warnings.push(made.warning);
    }
    if (errors.length > 0) continue;
    if (slug) usedSlugs.set(slug, sku);
    if (!existing) {
      const key = lookalikeKey(name, checked.primary, checked.purity, checked.net);
      const twin = key && lookalikes.get(key);
      if (twin) warnings.push(`This looks like the same item as SKU ${twin} (same name, metal, purity and weight)`);
      else if (key) lookalikes.set(key, sku);
      if (owner) warnings.push('This SKU was deleted before. The product is brought back with the details of this row and its old photos');
    }

    result.action = existing ? 'update' : 'create';
    result.existingId = owner?.id;
    result.restores = Boolean(owner?.is_deleted);
    result.product = toPlannedProduct(cells, checked, values, headers, slug);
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
