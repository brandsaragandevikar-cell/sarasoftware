import { productFacts, normalizePurity, type ProductForFacts } from '../search/product-facts.util';
import {
  ATTRIBUTE_PREFIX,
  COLUMNS,
  PRICE_KEYS,
  SAMPLE_SKU,
  checkCells,
  findByName,
  lookalikeKey,
  newSlug,
  readCells,
  simple,
  toPlannedProduct,
  type Cells,
  type ImportContext,
  type PlannedProduct,
} from './import-plan.util';

/** Written in a cell to make a value empty. An empty cell always means "leave it as it is". */
export const CLEAR = 'CLEAR';
export const DELETE = 'DELETE';
/** Excel cannot hold a longer text in one cell */
const MAX_CELL = 32_000;

type Component = {
  component_type: string;
  material?: string | null;
  purity?: string | null;
  weight?: number | null;
  weight_unit?: string | null;
  fixed_charge?: number | null;
  percentage_charge?: number | null;
  per_gram_charge?: number | null;
};

/** A product as it is in the CMS now, with what the plan needs to know about it. */
export interface CurrentProduct extends ProductForFacts {
  id: string;
  sku: string;
  name: string;
  slug: string;
  status: string;
  is_featured: boolean;
  brand: string | null;
  keywords: string[];
  category_id: string | null;
  collection_id: string | null;
  updated_at: Date;
  components: Component[];
  collection?: { name: string } | null;
  branches: Array<{ branch_id: string; availability_status: string; branch?: { code: string; status?: string } | null }>;
  images: Array<{ id: string }>;
  jewelleryPieces: Array<Record<string, unknown>>;
  _count?: { invoiceItems: number; jewelleryPieces: number };
}

export interface FieldChange {
  key: string;
  label: string;
  from: string;
  to: string;
}

/** What an update writes: only the details that differ. */
export interface ProductPatch {
  fields: Record<string, unknown>;
  metadata: Record<string, unknown>;
  removeMetadata: string[];
  attributes: Record<string, string | null>;
  branchIds?: string[];
  /** The complete new price details; [] removes them */
  components?: NonNullable<PlannedProduct['components']>;
  imageUrl?: string;
}

export interface EditRow {
  row: number;
  sku: string;
  name: string;
  action: 'create' | 'update' | 'unchanged' | 'delete' | 'error';
  errors: string[];
  warnings: string[];
  changes: FieldChange[];
  /** Changed in the CMS after this Excel was downloaded */
  stale?: boolean;
  existingId?: string;
  restores?: boolean;
  product?: PlannedProduct;
  patch?: ProductPatch;
}

const title = (metal: string) => metal.charAt(0) + metal.slice(1).toLowerCase();
const num = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
const tidy = (v: string) => v.replace(/\r\n?/g, '\n').trim();

/** Two metal or diamond parts do not fit in one Excel row. */
const hasManyParts = (p: CurrentProduct) =>
  (['METAL', 'DIAMOND'] as const).some((t) => p.components.filter((c) => c.component_type === t).length > 1);

/** The current details of a product, one text per column. The download writes these and the upload is compared with them. */
export function currentCells(p: CurrentProduct, ctx: Pick<ImportContext, 'categories'>): Cells {
  const facts = productFacts(p);
  const category = ctx.categories.find((c) => c.id === p.category_id);
  const parent = category?.parent_id ? ctx.categories.find((c) => c.id === category.parent_id) : undefined;
  const metals = facts.materials.filter((m) => m !== 'DIAMOND');
  const of = (type: string) => p.components.filter((c) => c.component_type === type);
  const sum = (type: string, key: 'fixed_charge' | 'percentage_charge' | 'per_gram_charge') => of(type).reduce((s, c) => s + (c[key] || 0), 0);
  const [making, perGram, fixed] = [sum('MAKING', 'percentage_charge'), sum('MAKING', 'per_gram_charge'), sum('MAKING', 'fixed_charge')];

  const cells: Array<[string, string]> = [
    ['sku', p.sku],
    ['name', p.name],
    ['slug', p.slug],
    ['description', p.description ?? ''],
    ['short_description', p.short_description ?? ''],
    ['keywords', p.keywords.join(', ')],
    ['category', (parent ?? category)?.name ?? ''],
    ['subcategory', parent ? category!.name : ''],
    ['collection', p.collection?.name ?? ''],
    ['brand', p.brand ?? ''],
    ['metal', facts.materials.map(title).join(', ')],
    ['primary_metal', metals.length > 1 && facts.primary_metal ? title(facts.primary_metal) : ''],
    ['purity', facts.purity ?? ''],
    ['product_type', p.product_type ?? 'JEWELLERY'],
    ['is_coin', p.product_type === 'COIN' ? 'Yes' : 'No'],
    ['status', p.status],
    ['is_featured', p.is_featured ? 'Yes' : 'No'],
    ['branches', p.branches.filter((b) => b.availability_status === 'ACTIVE' && b.branch).map((b) => b.branch!.code).sort().join(', ')],
    // As saved, also when it is below the net weight: that is a mistake to correct in Excel
    ['gross_weight', num(p.gross_weight || facts.gross_weight)],
    ['net_weight', num(facts.net_weight)],
    ['diamond_weight', num(facts.diamond_weight_ct)],
    // A saved charge of 0 means "no making charge", which is not the same as an empty cell
    ['making_charge', making || (of('MAKING').length > 0 && !perGram && !fixed) ? num(making) : ''],
    ['making_per_gram', perGram ? num(perGram) : ''],
    ['making_fixed', fixed ? num(fixed) : ''],
    ['diamond_quality', of('DIAMOND')[0]?.purity?.toUpperCase() ?? ''],
    ['stone_charge', num(sum('STONE', 'fixed_charge') || null)],
    ['other_charge', num(sum('OTHER', 'fixed_charge') || null)],
    ...facts.attributes.map((a): [string, string] => [`${ATTRIBUTE_PREFIX}${a.label}`, a.value]),
  ];
  return new Map(cells.filter(([, v]) => v !== ''));
}

/** Long texts do not fit in an Excel cell; such a cell is left empty, so the upload keeps the text. */
export const fitsInCell = (value: string) => value.length <= MAX_CELL;

const NUMBERS = ['gross_weight', 'net_weight', 'diamond_weight', 'making_charge', 'making_per_gram', 'making_fixed', 'stone_charge', 'other_charge'];
const LISTS = ['keywords', 'branches', 'metal'];

/** Writes a value the same way however it was typed, so "22 kt" and "22K" are not a change. */
function canonical(key: string, value: string, ctx: ImportContext): string {
  const v = tidy(value);
  if (NUMBERS.includes(key)) {
    const n = Number(v.replace(/[,₹]/g, ''));
    return Number.isFinite(n) ? String(n) : v;
  }
  if (key === 'purity') return normalizePurity(v) ?? '';
  if (key === 'name') return v.replace(/\s+/g, ' ');
  if (key === 'category' || key === 'subcategory') return findByName(ctx.categories.filter((c) => key === 'category' || c.parent_id), v)?.id ?? v;
  if (key === 'collection') return findByName(ctx.collections, v)?.id ?? v;
  if (LISTS.includes(key)) {
    const parts = v.split(key === 'metal' ? /[,/+&]/ : ',').map((x) => x.trim()).filter(Boolean);
    return (key === 'keywords' ? parts : parts.map((x) => x.toLowerCase()).sort()).join(',');
  }
  if (key === 'is_coin' || key === 'is_featured') return ['yes', 'y', 'true', '1'].includes(v.toLowerCase()) ? 'yes' : ['no', 'n', 'false', '0'].includes(v.toLowerCase()) ? 'no' : v;
  if (key === 'diamond_quality' && v.toUpperCase() === 'STANDARD') return ''; // saved as "no quality"
  if (['status', 'product_type', 'primary_metal', 'diamond_quality'].includes(key)) return v.toUpperCase();
  return v;
}

const LABELS = new Map(COLUMNS.map((c) => [c.key, c.header]));
const label = (key: string) => LABELS.get(key) ?? key.slice(ATTRIBUTE_PREFIX.length).trim();
const NOT_CLEARABLE = ['sku', 'name', 'status', 'product_type', 'is_coin', 'is_featured', 'image_url'];
/** Where productFacts() also looks for a value: these must go too when the value is cleared or replaced. */
const METADATA: Record<string, { key?: string; also: string[] }> = {
  metal: { key: 'Metal', also: ['Materials', 'Primary Metal'] },
  primary_metal: { key: 'Primary Metal', also: [] },
  purity: { key: 'Purity', also: [] },
  diamond_weight: { key: 'Diamond Weight (ct)', also: ['Di. Wt'] },
  net_weight: { also: ['Net Weight (g)', 'Net Wt'] },
  gross_weight: { also: ['Gross Weight (g)', 'Gross Wt'] },
};

/**
 * Compares an edited "all products" Excel with the CMS, row by row. Changes nothing.
 * photos: how many new photos the uploaded ZIP has for each SKU of the file.
 */
export function planEdit(
  rows: Array<{ row: number; values: Record<string, unknown> }>,
  headers: Map<string, string>,
  ctx: ImportContext,
  products: CurrentProduct[],
  options: { canDelete: boolean; photos?: Map<string, number> },
): EditRow[] {
  const byId = new Map(products.map((p) => [p.id, p]));
  const bySku = new Map(products.map((p) => [p.sku, p]));
  const usedSlugs = new Map(ctx.slugs);
  const lookalikes = new Map(ctx.lookalikes);
  const rowOfSku = new Map<string, number>();
  const rowOfProduct = new Map<string, number>();
  const planned: EditRow[] = [];

  for (const { row, values } of rows) {
    const { cells, warnings } = readCells(values, headers);
    const sku = cells.get('sku') ?? '';
    if (sku === SAMPLE_SKU) continue;
    const id = cells.get('product_id');
    const current = (id ? byId.get(id) : undefined) ?? bySku.get(sku);
    const result: EditRow = { row, sku: sku || current?.sku || '', name: cells.get('name') ?? current?.name ?? '', action: 'error', errors: [], warnings, changes: [] };
    const { errors } = result;
    planned.push(result);

    if (!sku) errors.push('SKU is missing');
    const earlier = (sku && rowOfSku.get(sku)) || (current && rowOfProduct.get(current.id));
    if (earlier) {
      errors.push(`${result.sku} is already in row ${earlier} of this file`);
      continue;
    }
    if (sku) rowOfSku.set(sku, row);
    if (current) rowOfProduct.set(current.id, row);

    const action = cells.get('action')?.toUpperCase();
    if (action && action !== DELETE) errors.push(`Action '${cells.get('action')}' is not known. Write ${DELETE} or leave it empty`);
    if (action === DELETE) {
      planDelete(result, current, options.canDelete);
      continue;
    }
    if (current) planUpdate(result, current, cells, ctx, options.photos?.get(sku) ?? 0);
    else planCreate(result, cells, values, headers, ctx, usedSlugs, lookalikes, Boolean(id));
  }
  return planned;
}

function planDelete(result: EditRow, current: CurrentProduct | undefined, canDelete: boolean) {
  if (!current) result.errors.push('This product is not in the CMS, so it cannot be deleted');
  else if (!canDelete) result.errors.push('Only an Admin or Super Admin can delete products');
  else if (current._count?.invoiceItems) result.errors.push('This product is on a bill, so it cannot be deleted. Set its Status to INACTIVE to hide it');
  else if (current._count?.jewelleryPieces) result.errors.push('This product has a tagged piece, so it cannot be deleted. Set its Status to INACTIVE to hide it');
  if (result.errors.length > 0) return;
  result.action = 'delete';
  result.existingId = current!.id;
  result.name = current!.name;
}

function planCreate(
  result: EditRow,
  cells: Cells,
  values: Record<string, unknown>,
  headers: Map<string, string>,
  ctx: ImportContext,
  usedSlugs: Map<string, string>,
  lookalikes: Map<string, string>,
  hadId: boolean,
) {
  const { errors, warnings, sku } = result;
  for (const [key, value] of cells) if (value === CLEAR) cells.delete(key);
  const name = (cells.get('name') ?? '').replace(/\s+/g, ' ');
  if (!name) errors.push('Name is missing');
  if (hadId) warnings.push('The product of this row is no longer in the CMS, so it is added as a new product');
  const owner = ctx.existing.get(sku); // only a deleted product can still own the SKU here
  const checked = checkCells(cells, ctx, undefined, values['Cntr Name']);
  errors.push(...checked.issues.map((i) => i.message));
  warnings.push(...checked.warnings);
  let slug: string | undefined;
  if (!owner && sku && name) {
    const made = newSlug(cells.get('slug'), name, sku, usedSlugs);
    slug = made.slug;
    if (made.error) errors.push(made.error);
    else if (made.warning) warnings.push(made.warning);
  }
  if (errors.length > 0) return;
  if (slug) usedSlugs.set(slug, sku);
  const key = lookalikeKey(name, checked.primary, checked.purity, checked.net);
  const twin = key && lookalikes.get(key);
  if (twin) warnings.push(`This looks like the same item as SKU ${twin} (same name, metal, purity and weight)`);
  else if (key) lookalikes.set(key, sku);
  if (owner) warnings.push('This SKU was deleted before. The product is brought back with the details of this row and its old photos');
  result.action = 'create';
  result.existingId = owner?.id;
  result.restores = Boolean(owner);
  result.product = toPlannedProduct(cells, checked, values, headers, slug);
}

function planUpdate(result: EditRow, current: CurrentProduct, cells: Cells, ctx: ImportContext, newPhotos: number) {
  const { errors, warnings } = result;
  const before = currentCells(current, ctx);
  const merged: Cells = new Map(before);
  const changed = new Set<string>();

  for (const [key, value] of cells) {
    if (['action', 'current_price', 'photos', 'last_changed', 'product_id'].includes(key)) continue;
    const old = before.get(key) ?? '';
    if (key === 'slug') {
      if (value !== old) warnings.push('The web address of an existing product is not changed, so old links keep working');
      continue;
    }
    if (key === 'image_url') {
      if (current.images.length > 0) continue; // a link only fills a gap
      changed.add(key);
      merged.set(key, value);
      continue;
    }
    const isAttribute = key.startsWith(ATTRIBUTE_PREFIX);
    const own = isAttribute ? ([...before.keys()].find((k) => k.startsWith(ATTRIBUTE_PREFIX) && simple(k) === simple(key)) ?? key) : key;
    const oldValue = before.get(own) ?? '';
    if (value === CLEAR) {
      if (oldValue === '') continue;
      if (NOT_CLEARABLE.includes(key)) {
        errors.push(`${label(key)} cannot be empty`);
        continue;
      }
      merged.delete(own);
      changed.add(own);
    } else if (canonical(key, value, ctx) !== canonical(key, oldValue, ctx)) {
      // The ERP writes 0 for "not filled in"; only a making charge can really be 0
      if (Number(value) === 0 && NUMBERS.includes(key) && !key.startsWith('making')) continue;
      merged.set(own, tidy(value));
      changed.add(own);
    }
  }

  // Type and Is Coin say the same thing: the one that was changed decides
  if (changed.has('product_type') && !changed.has('is_coin')) merged.delete('is_coin');
  if (changed.has('is_coin') && !changed.has('product_type')) {
    if (canonical('is_coin', merged.get('is_coin')!, ctx) === 'yes') merged.delete('product_type');
    else if (before.get('product_type') === 'COIN') merged.set('product_type', 'JEWELLERY');
  }
  // Another category: a subcategory of the old one no longer fits, unless the sheet names a new one
  if (changed.has('category') && !changed.has('subcategory') && merged.has('subcategory')) {
    merged.delete('subcategory');
    changed.add('subcategory');
  }
  // Only one metal left: the old choice between several metals means nothing
  if (changed.has('metal') && !changed.has('primary_metal')) merged.delete('primary_metal');

  const pricing = [...changed].filter((k) => PRICE_KEYS.includes(k));
  if (pricing.length > 0 && current.jewelleryPieces.length > 0 && pricing.some((k) => ['metal', 'primary_metal', 'purity', 'net_weight', 'diamond_weight'].includes(k))) {
    errors.push('This product has a tagged piece. Change its metal, purity or weight in the Barcode Department');
  }
  if (pricing.length > 0 && hasManyParts(current)) errors.push('This product has several metal or diamond parts. Change its price details in the CMS');
  if (changed.has('sku')) {
    const owner = ctx.existing.get(merged.get('sku')!);
    if (owner && owner.id !== current.id) errors.push(`SKU ${merged.get('sku')} is already used by ${owner.is_deleted ? 'a deleted product' : 'another product'}`);
  }

  const checked = checkCells(merged, ctx, current);
  // An old mistake in a detail that is not changed here must not stop the row
  errors.push(...checked.issues.filter((i) => i.keys.some((k) => changed.has(k))).map((i) => i.message));
  if (errors.length > 0) return;

  result.changes = [...changed].map((key) => ({ key, label: label(key), from: before.get(key) ?? '', to: merged.get(key) ?? '' }));
  if (newPhotos > 0) {
    result.changes.push({ key: 'images', label: 'Photos', from: `${current.images.length}`, to: `${newPhotos} new, replacing the old ones` });
  }
  result.existingId = current.id;
  result.name = current.name;
  result.sku = current.sku;
  if (result.changes.length === 0) {
    result.action = 'unchanged';
    result.warnings = [];
    return;
  }
  result.action = 'update';
  if (pricing.length > 0) warnings.push(...checked.warnings.filter((w) => /price/i.test(w)));
  if (changed.has('sku')) warnings.push(`The SKU changes to ${merged.get('sku')}. Photos and Excel files named with the old SKU will no longer match`);
  const downloaded = Date.parse(cells.get('last_changed') ?? '');
  result.stale = Number.isFinite(downloaded) && current.updated_at.getTime() > downloaded;
  if (result.stale) warnings.push('This product was changed in the CMS after you downloaded the Excel. Replacing may bring back old values');
  result.patch = toPatch(current, changed, merged, checked, pricing.length > 0);
}

function toPatch(current: CurrentProduct, changed: Set<string>, merged: Cells, checked: ReturnType<typeof checkCells>, repriced: boolean): ProductPatch {
  const patch: ProductPatch = { fields: {}, metadata: {}, removeMetadata: [], attributes: {} };
  const { fields } = patch;
  for (const key of changed) {
    if (['sku', 'description', 'short_description', 'brand'].includes(key)) fields[key] = merged.get(key) ?? null;
    else if (key === 'name') fields.name = merged.get('name')!.replace(/\s+/g, ' ');
    else if (key === 'keywords') fields.keywords = checked.keywords ?? [];
    else if (key === 'category' || key === 'subcategory') fields.category_id = checked.category?.id ?? null;
    else if (key === 'collection') fields.collection_id = checked.collectionId ?? null;
    else if (key === 'product_type' || key === 'is_coin') fields.product_type = checked.productType ?? 'JEWELLERY';
    else if (key === 'status') fields.status = checked.status;
    else if (key === 'is_featured') fields.is_featured = checked.isFeatured;
    else if (key === 'gross_weight') fields.gross_weight = checked.gross ?? null;
    else if (key === 'net_weight') fields.net_weight = checked.net ?? null;
    else if (key === 'branches') patch.branchIds = merged.has('branches') ? (checked.branchIds ?? []) : [];
    else if (key === 'image_url') patch.imageUrl = checked.imageUrl;
    else if (key.startsWith(ATTRIBUTE_PREFIX)) {
      const def = productFacts(current).attributes.find((a) => simple(`${ATTRIBUTE_PREFIX}${a.label}`) === simple(key));
      if (!merged.has(key) && def) patch.attributes[def.key] = null;
    }

    const stored = METADATA[key];
    if (!stored) continue;
    patch.removeMetadata.push(...stored.also, ...(stored.key ? [stored.key] : []));
    const value = { metal: checked.metals.join(', '), primary_metal: checked.primary, purity: checked.purity, diamond_weight: checked.diamond }[key];
    if (stored.key && merged.has(key) && value) patch.metadata[stored.key] = value;
  }
  if ([...changed].some((k) => k.startsWith(ATTRIBUTE_PREFIX))) Object.assign(patch.attributes, checked.attributes);
  // Price details are one unit: they are written again as a whole, from the details the product has after this change
  if (repriced && (checked.components || current.components.length > 0)) {
    patch.components = checked.components ?? pricedWithoutCharges(checked);
  }
  return patch;
}

/** A product that had price details but has no making or stone charge keeps following the rates and the pricing rules. */
function pricedWithoutCharges(checked: ReturnType<typeof checkCells>): NonNullable<PlannedProduct['components']> {
  const { primary: material, purity, net, diamond } = checked;
  if (!material || material === 'DIAMOND' || !purity || net === undefined || (checked.metals.includes('DIAMOND') && diamond === undefined)) return [];
  return [
    { component_type: 'METAL', material, purity, weight: net, weight_unit: 'GM', rate_source: `${material}_${purity}` },
    ...(diamond !== undefined ? [{ component_type: 'DIAMOND', material: 'DIAMOND', purity: null, weight: diamond, weight_unit: 'CT', rate_source: 'DIAMOND' }] : []),
  ];
}
