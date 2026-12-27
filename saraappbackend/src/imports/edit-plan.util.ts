/**
 * "Edit existing products": compares an edited product Excel (sheets Products and Sub-items, see product-sheet.util)
 * with the CMS, line by line, and works out what each line would change. Changes nothing itself.
 */
import * as xlsx from 'xlsx';
import { GOLD_PURITIES, normalizeMetal, normalizePurity } from '../search/product-facts.util';
import {
  ERP_VALUE,
  LABOUR_FIELD,
  TAG_COLUMNS,
  TAG_NUMBERS,
  hasDiamond,
  isFixed,
  itemComponents,
  itemProblems,
  labourOf,
  netWeight,
  newKey,
  plainNumber,
  sameItem,
  tagDetailsOf,
  tagProblems,
  type ItemPart,
  type LabourType,
  type SubItem,
  type SubItemType,
  type TagDetails,
} from '../products/item-row';
import { ATTRIBUTE_PREFIX, DIAMOND_QUALITIES, checkCells, findByName, lookalikeKey, newSlug, simple, type ImportContext, type PlannedProduct } from './import-plan.util';
import {
  FIXED_LABEL,
  LABOUR_TYPE_LABELS,
  METAL_LABELS,
  PRODUCT_COLUMNS,
  PRODUCT_SHEET,
  PRODUCT_TYPE_LABELS,
  SOLD_OUT_LABELS,
  STATUS_LABELS,
  SUB_ITEM_COLUMNS,
  SUB_ITEM_SHEET,
  SUB_TYPE_LABELS,
  productCells,
  sheetItem,
  type SheetColumn,
  type SheetProduct,
} from './product-sheet.util';

/** Written in a cell to make a value empty. An empty cell always means "leave it as it is". */
export const CLEAR = 'CLEAR';
export const DELETE = 'DELETE';
const MAX_FEATURED = 6;
const MAX_KEYWORDS = 30;
const MAX_KEYWORD_LENGTH = 60;

/** A product as it is in the CMS now, with what the plan needs to know about it. */
export interface CurrentProduct extends SheetProduct {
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
  /** The complete new price details */
  components?: Array<Record<string, unknown>>;
  /** Website photo links, the main one first; replaces all */
  images?: string[];
  /** Replaces all recommended products */
  recommendedIds?: string[];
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

/** One filled-in line of a sheet: the Excel row number and the text of each filled-in cell, by column key */
export interface SheetLine {
  row: number;
  values: Map<string, string>;
  warnings: string[];
}

export interface EditFile {
  products: SheetLine[];
  /** null: the file has no Sub-items sheet, so sub-items stay as they are */
  subItems: SheetLine[] | null;
}

/** Columns that only the download of before 23 December 2026 had */
const OLD_HEADERS = ['Making Charge %', 'Making Fixed Rs', 'Making Rs per gram', 'Stone Charge Rs', 'Other Charge Rs', 'Current Price', 'Net Weight (g)', 'Number of Photos'].map(simple);
const READ_ONLY = new Set(PRODUCT_COLUMNS.filter((c) => c.readOnly).map((c) => c.key));
const ITEM_KEYS = ['metal', 'purity', 'gross', 'labour_type', 'labour'];
const TAG_KEYS = Object.keys(TAG_COLUMNS) as Array<keyof TagDetails>;
/** What the download writes in Total + GST for a product without a price */
const ON_REQUEST = 'on request';
const NOT_CLEARABLE = new Set(['sku', 'status', 'product_type', 'is_featured', 'on_website_app', 'metal', 'purity', 'gross', 'labour_type']);
const LABELS = new Map(PRODUCT_COLUMNS.map((c) => [c.key, c.header]));
const label = (key: string) => LABELS.get(key) ?? `Attribute: ${key.slice(ATTRIBUTE_PREFIX.length)}`;
const YES = ['yes', 'y', 'true', '1'];
const NO = ['no', 'n', 'false', '0'];
const PHOTO_LINK = /^(https?:\/\/\S+|\/uploads\/\S+)$/i;

const tidy = (v: string) => v.replace(/\r\n?/g, '\n').trim();
const listOf = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);
export const linksOf = (v: string) => v.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
const yesNo = (v: string): boolean | undefined => (YES.includes(v.trim().toLowerCase()) ? true : NO.includes(v.trim().toLowerCase()) ? false : undefined);
/** The code for a word of the sheet: "Coin or bar" or COIN -> COIN */
const codeOf = (labels: Record<string, string>, v: string): string | undefined => {
  const wanted = simple(v);
  return Object.entries(labels).find(([code, name]) => simple(code) === wanted || simple(name) === wanted)?.[0];
};
const labourTypeOf = (v: string): LabourType | undefined => (v.trim() === '%' ? 'PERCENT' : (codeOf({ ...LABOUR_TYPE_LABELS, PER_GM: 'per gm' }, v)?.replace('PER_GM', 'PER_GRAM') as LabourType | undefined));
const tagDateOf = (v: string) => tagDetailsOf({ [TAG_COLUMNS.tag_date]: v }).tag_date;
/** A tag detail as it is saved: a day as 2025-11-15, "₹ 1,250" as 1250 */
const tagValueOf = (key: keyof TagDetails, v: string) => (key === 'tag_date' || key === 'vch_date' ? tagDateOf(v) : key in TAG_NUMBERS ? plainNumber(v) : tidy(v));
/** Calculated for a product with a Diamond sub-item, so then the file's values are not used */
const DIAMOND_KEYS = ['di_wt', 'di_amt'] as const;

function cellText(value: unknown): { text: string; error?: string } {
  if (value === null || value === undefined) return { text: '' };
  if (typeof value === 'boolean') return { text: value ? 'Yes' : 'No' };
  const text = tidy(String(value));
  if (/^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!)$/i.test(text)) return { text: '', error: text };
  return { text };
}

function readLines(sheet: xlsx.WorkSheet | undefined, columns: SheetColumn[], withAttributes: boolean) {
  const grid = sheet ? xlsx.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true, blankrows: true }) : [];
  const headers = (grid[0] ?? []).map((h) => String(h ?? '').trim());
  const byName = new Map<string, string>();
  for (const c of columns) for (const name of [c.header, ...(c.aliases ?? [])]) byName.set(simple(name), c.key);
  const keys = headers.map((h) => {
    if (!h) return null;
    if (withAttributes && h.toLowerCase().startsWith('attribute:')) return `${ATTRIBUTE_PREFIX}${h.slice('attribute:'.length).trim()}`;
    return byName.get(simple(h)) ?? null;
  });
  const lines: SheetLine[] = [];
  grid.slice(1).forEach((cells, i) => {
    const line: SheetLine = { row: i + 2, values: new Map(), warnings: [] };
    keys.forEach((key, c) => {
      if (!key || line.values.has(key)) return;
      const { text, error } = cellText(cells[c]);
      if (error) line.warnings.push(`${headers[c]}: the cell holds the Excel error ${error} and was ignored`);
      else if (text !== '') line.values.set(key, text);
    });
    if (line.values.size > 0) lines.push(line);
  });
  return { headers, keys: new Set(keys.filter((k): k is string => Boolean(k))), unknown: headers.filter((h, i) => h && !keys[i]), lines };
}

/** Reads the Products and Sub-items sheets of an uploaded product Excel. */
export function readEditSheets(book: xlsx.WorkBook) {
  const named = (name: string) => book.SheetNames.find((n) => simple(n) === simple(name));
  const products = readLines(book.Sheets[named(PRODUCT_SHEET) ?? book.SheetNames[0]], PRODUCT_COLUMNS, true);
  const subName = named(SUB_ITEM_SHEET);
  const subItems = subName ? readLines(book.Sheets[subName], SUB_ITEM_COLUMNS, false) : null;
  return {
    products: products.lines,
    subItems: subItems ? subItems.lines : null,
    oldLayout: products.headers.some((h) => OLD_HEADERS.includes(simple(h))),
    hasSku: products.keys.has('sku'),
    unknown: [...products.unknown, ...(subItems?.unknown ?? []).map((h) => `${SUB_ITEM_SHEET}: ${h}`)],
  };
}

/** Writes a value the same way however it was typed, so "22 kt" and "22K" or "yes" and "Yes" are not a change. */
function canonical(key: string, value: string, ctx: ImportContext): string {
  const v = tidy(value);
  if (key in TAG_NUMBERS) {
    const plain = plainNumber(v);
    return plain && Number.isFinite(Number(plain)) ? String(Number(plain)) : plain;
  }
  switch (key) {
    case 'name':
      return v.replace(/\s+/g, ' ');
    case 'tag_date':
    case 'vch_date':
      return tagDateOf(v);
    case 'product_type':
      return codeOf(PRODUCT_TYPE_LABELS, v) ?? v;
    case 'status':
      return codeOf(STATUS_LABELS, v) ?? v;
    case 'sold_out_display':
      return codeOf(SOLD_OUT_LABELS, v) ?? v;
    case 'on_website_app':
    case 'is_featured':
      return String(yesNo(v) ?? v);
    case 'category':
      return findByName(ctx.categories, v)?.id ?? v;
    case 'subcategory':
      return findByName(ctx.categories.filter((c) => c.parent_id), v)?.id ?? v;
    case 'collection':
      return findByName(ctx.collections, v)?.id ?? v;
    case 'stores':
      return listOf(v).map((x) => x.toLowerCase()).sort().join(',');
    case 'keywords':
      return listOf(v).join(',');
    case 'recommended':
      return listOf(v).map((x) => x.toUpperCase()).join(',');
    case 'system_photos':
    case 'website_photos':
      return linksOf(v).join('\n');
    default:
      return v;
  }
}

function purityProblems(item: ItemPart): string[] {
  const allowed: Record<string, readonly string[]> = { GOLD: GOLD_PURITIES, SILVER: ['92.5', '999'], PLATINUM: ['950'] };
  const options = allowed[item.material];
  const purity = item.purity.trim();
  if (!purity || !options || isFixed(item) || options.includes(purity)) return [];
  return [`Purity '${purity}' is not valid for ${item.material.toLowerCase()} (use ${[...options, FIXED_LABEL].join(', ')})`];
}

/** The sub-items of a product from its lines on the Sub-items sheet, in the order of the column No. */
function readSubItems(lines: SheetLine[]): { subItems: SubItem[]; errors: string[] } {
  const errors: string[] = [];
  const at = (line: SheetLine) => Number(line.values.get('no')) || Number.MAX_SAFE_INTEGER;
  const subItems = [...lines]
    .sort((a, b) => at(a) - at(b) || a.row - b.row)
    .map((line): SubItem => {
      const v = (key: string) => line.values.get(key) ?? '';
      const where = `${SUB_ITEM_SHEET} row ${line.row}`;
      const type = codeOf(SUB_TYPE_LABELS, v('type') || 'Stone') as SubItemType | undefined;
      if (!type) errors.push(`${where}: Type '${v('type')}' is not Stone, Diamond or Other`);
      const quality = v('quality').toUpperCase() === 'STANDARD' ? '' : v('quality').toUpperCase();
      if (type === 'DIAMOND' && quality && !DIAMOND_QUALITIES.includes(quality)) errors.push(`${where}: Diamond Quality '${v('quality')}' is not one of ${DIAMOND_QUALITIES.join(', ')}`);
      const less = v('less') === '' ? true : yesNo(v('less'));
      if (less === undefined) errors.push(`${where}: Less from net must be Yes or No`);
      const number = (key: string) => v(key).replace(/[,₹\s]/g, '');
      return { key: newKey(), type: type ?? 'STONE', name: v('name'), quality: type === 'DIAMOND' ? quality : '', less: less ?? true, weight: number('weight'), amount: number('amount'), labour: number('labour') };
    });
  return { subItems, errors };
}

const subItemText = (s: SubItem | undefined) =>
  s
    ? [
        SUB_TYPE_LABELS[s.type],
        s.name.trim() || (s.type === 'DIAMOND' ? 'DIAMOND' : ''),
        s.type === 'DIAMOND' ? s.quality || 'Standard' : '',
        s.less ? 'less' : 'not less',
        s.weight ? `${s.weight} ${s.type === 'DIAMOND' ? 'ct' : 'g'}` : '',
        s.type !== 'DIAMOND' && Number(s.amount) ? `₹${s.amount}` : '',
        Number(s.labour) ? `labour ₹${s.labour}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

const purityText = (item: ItemPart) => (isFixed(item) ? FIXED_LABEL : item.purity);

/** Old and new of the item columns and of every sub-item that differs */
function itemChanges(before: ItemPart, after: ItemPart): FieldChange[] {
  const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase() || (a.trim() !== '' && b.trim() !== '' && Number(a) === Number(b));
  const pairs: Array<[string, string, string]> = [
    ['metal', METAL_LABELS[before.material] ?? before.material, METAL_LABELS[after.material] ?? after.material],
    ['purity', purityText(before), purityText(after)],
    ['gross', before.gross, after.gross],
    ['labour_type', LABOUR_TYPE_LABELS[before.labour_type], LABOUR_TYPE_LABELS[after.labour_type]],
    ['labour', labourOf(before), labourOf(after)],
    // A Fixed product: its price including GST, typed in Total + GST
    ...(isFixed(after) ? [['total', isFixed(before) ? (before.fixed_price ?? '') : '', after.fixed_price ?? ''] as [string, string, string]] : []),
  ];
  const changes = pairs.filter(([, from, to]) => !same(from, to)).map(([key, from, to]) => ({ key, label: label(key), from, to }));
  for (let i = 0; i < Math.max(before.subItems.length, after.subItems.length); i++) {
    const [from, to] = [subItemText(before.subItems[i]), subItemText(after.subItems[i])];
    if (from !== to) changes.push({ key: `sub_item_${i + 1}`, label: `Sub-item ${i + 1}`, from, to });
  }
  return changes;
}

/** The item of a line: the item columns and the sub-items, on top of `start` */
function readItem(start: ItemPart, cells: Map<string, string>, subLines: SheetLine[] | null, errors: string[]): ItemPart {
  const item: ItemPart = { ...start, subItems: start.subItems.map((s) => ({ ...s })) };
  const take = (key: string, apply: (value: string) => string | null) => {
    const raw = cells.get(key);
    if (raw === undefined) return;
    const clear = raw.toUpperCase() === CLEAR;
    if (clear && NOT_CLEARABLE.has(key)) {
      errors.push(`${label(key)} cannot be empty`);
      return;
    }
    const problem = apply(clear ? '' : raw);
    if (problem) errors.push(problem);
  };
  take('metal', (v) => {
    const metal = normalizeMetal(v);
    if (!metal || metal === 'DIAMOND') return `Metal '${v}' is not Gold, Silver or Platinum`;
    item.material = metal;
    return null;
  });
  take('purity', (v) => {
    item.purity = normalizePurity(v) ?? v.trim().toUpperCase();
    return null;
  });
  take('gross', (v) => {
    item.gross = v.replace(/[,\s]/g, '');
    return null;
  });
  take('labour_type', (v) => {
    const type = labourTypeOf(v);
    if (!type) return `Labour Rate Type '${v}' is not % of Amount, Fixed or Per gram`;
    item.labour_type = type;
    return null;
  });
  take('labour', (v) => {
    item[LABOUR_FIELD[item.labour_type]] = v.replace(/[,₹%\s]/g, '');
    return null;
  });
  // Total + GST is read only, except for Purity Fixed: there it is the price. "On request" (no price yet) changes nothing.
  if (isFixed(item)) {
    take('total', (v) => {
      if (v.trim().toLowerCase() !== ON_REQUEST) item.fixed_price = v.replace(/[,₹\s]/g, '');
      return null;
    });
  }
  if (subLines) {
    const read = readSubItems(subLines);
    errors.push(...read.errors);
    item.subItems = read.subItems;
  }
  return item;
}

interface Checked {
  checked: ReturnType<typeof checkCells>;
  onWebsite?: boolean;
  soldOut?: string;
  recommendedIds?: string[];
}

/** Checks the columns other than the item: category, store, homepage, photos, recommended products... */
function checkDetails(
  merged: (key: string) => string,
  touched: (key: string) => boolean,
  attributeKeys: string[],
  ctx: ImportContext,
  bySku: Map<string, CurrentProduct>,
  self: string | undefined,
  existing: { category_id: string | null } | undefined,
  errors: string[],
  warnings: string[],
): Checked {
  // The template's checks, in its own words, for the columns it knows
  const cells = new Map<string, string>();
  for (const [key, own] of [['category', 'category'], ['subcategory', 'subcategory'], ['collection', 'collection'], ['branches', 'stores'], ['keywords', 'keywords']]) {
    if (merged(own)) cells.set(key, merged(own));
  }
  const code = (key: string, labels: Record<string, string>, legacy: string, what: string) => {
    const value = merged(key);
    if (!value) return;
    const found = codeOf(labels, value);
    if (found) cells.set(legacy, found);
    else if (touched(key)) errors.push(`${label(key)} '${value}' is not one of: ${Object.values(labels).join(', ')}${what}`);
  };
  code('product_type', PRODUCT_TYPE_LABELS, 'product_type', '');
  code('status', STATUS_LABELS, 'status', '');
  const featured = merged('is_featured');
  if (featured) {
    const yes = yesNo(featured);
    if (yes !== undefined) cells.set('is_featured', yes ? 'yes' : 'no');
    else if (touched('is_featured')) errors.push(`${label('is_featured')} must be Yes or No, not '${featured}'`);
  }
  for (const key of attributeKeys) if (merged(key)) cells.set(key, merged(key));
  const checked = checkCells(cells, ctx, existing);
  const ownKey: Record<string, string> = { branches: 'stores' };
  errors.push(...checked.issues.filter((i) => i.keys.some((k) => touched(ownKey[k] ?? k))).map((i) => i.message));
  if (!existing) warnings.push(...checked.warnings);

  const result: Checked = { checked };
  if (touched('keywords')) {
    const words = listOf(merged('keywords'));
    if (words.length > MAX_KEYWORDS) errors.push(`Search keywords: at most ${MAX_KEYWORDS}`);
    if (words.some((w) => w.length > MAX_KEYWORD_LENGTH)) errors.push(`Search keywords: each at most ${MAX_KEYWORD_LENGTH} letters, separated by commas`);
  }
  if (touched('on_website_app') && merged('on_website_app')) {
    result.onWebsite = yesNo(merged('on_website_app'));
    if (result.onWebsite === undefined) errors.push(`${label('on_website_app')} must be Yes or No, not '${merged('on_website_app')}'`);
  }
  if (touched('sold_out_display')) {
    result.soldOut = codeOf(SOLD_OUT_LABELS, merged('sold_out_display'));
    if (result.soldOut === undefined) errors.push(`${label('sold_out_display')} '${merged('sold_out_display')}' is not one of: ${Object.values(SOLD_OUT_LABELS).join(', ')}`);
  }
  if (touched('recommended')) {
    const skus = listOf(merged('recommended'));
    const found = skus.map((sku) => bySku.get(sku.toUpperCase()));
    const missing = skus.filter((_, i) => !found[i]);
    if (missing.length > 0) errors.push(`Recommended Products: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not in the CMS`);
    else if (self && found.some((p) => p!.id === self)) errors.push('Recommended Products: a product cannot recommend itself');
    else result.recommendedIds = [...new Set(found.map((p) => p!.id))];
  }
  for (const key of ['system_photos', 'website_photos']) {
    if (!touched(key)) continue;
    const bad = linksOf(merged(key)).find((link) => !PHOTO_LINK.test(link));
    if (bad) errors.push(`${label(key)}: '${bad}' must start with https:// or /uploads/`);
  }
  return result;
}

/**
 * Compares an edited product Excel with the CMS. Changes nothing.
 * photos: how many new photos the uploaded ZIP has for each Tag No of the file.
 */
export function planEdit(
  file: EditFile,
  ctx: ImportContext,
  products: CurrentProduct[],
  options: { canDelete: boolean; photos?: Map<string, number> },
): { rows: EditRow[]; notes: string[] } {
  const byId = new Map(products.map((p) => [p.id, p]));
  const bySku = new Map(products.map((p) => [p.sku, p]));
  const byUpperSku = new Map(products.map((p) => [p.sku.toUpperCase(), p]));
  const usedSlugs = new Map(ctx.slugs);
  const lookalikes = new Map(ctx.lookalikes);
  const rowOfSku = new Map<string, number>();
  const rowOfProduct = new Map<string, number>();
  const planned: EditRow[] = [];
  const homepage = new Map<EditRow, boolean>();

  // Sub-item lines, by the product they belong to
  const subLines = new Map<string, SheetLine[]>();
  for (const line of file.subItems ?? []) {
    const id = line.values.get('product_id');
    const group = id ? `id:${id}` : `sku:${(line.values.get('sku') ?? '').toUpperCase()}`;
    subLines.set(group, [...(subLines.get(group) ?? []), line]);
  }
  const used = new Set<string>();
  const linesOf = (current: CurrentProduct | undefined, sku: string) => {
    if (!file.subItems) return null;
    const groups = new Set([...(current ? [`id:${current.id}`, `sku:${current.sku.toUpperCase()}`] : []), `sku:${sku.toUpperCase()}`]);
    return [...groups].flatMap((group) => {
      used.add(group);
      return subLines.get(group) ?? [];
    });
  };

  for (const { row, values: cells, warnings } of file.products) {
    const sku = cells.get('sku') ?? '';
    const id = cells.get('product_id');
    const current = (id ? byId.get(id) : undefined) ?? bySku.get(sku);
    const result: EditRow = { row, sku: sku || current?.sku || '', name: cells.get('name') ?? current?.name ?? '', action: 'error', errors: [], warnings: [...warnings], changes: [] };
    planned.push(result);
    const lines = linesOf(current, sku);

    if (!sku) result.errors.push('Tag No / SKU is missing');
    const earlier = (sku && rowOfSku.get(sku)) || (current && rowOfProduct.get(current.id));
    if (earlier) {
      result.errors.push(`${result.sku} is already in row ${earlier} of this file`);
      continue;
    }
    if (sku) rowOfSku.set(sku, row);
    if (current) rowOfProduct.set(current.id, row);

    const action = cells.get('action')?.toUpperCase();
    if (action && action !== DELETE) result.errors.push(`Action '${cells.get('action')}' is not known. Write ${DELETE} or leave it empty`);
    if (action === DELETE) {
      planDelete(result, current, options.canDelete);
      continue;
    }
    const featured = current
      ? planUpdate(result, current, cells, lines, ctx, byUpperSku, options.photos?.get(sku) ?? 0)
      : planCreate(result, cells, lines, ctx, byUpperSku, usedSlugs, lookalikes, Boolean(id));
    if (featured !== undefined && result.errors.length === 0) homepage.set(result, featured);
  }

  // The homepage has room for 6: products taken off make room first
  let count = products.filter((p) => p.is_featured).length;
  for (const [, on] of homepage) if (!on) count--;
  for (const [result, on] of homepage) {
    if (!on || ++count <= MAX_FEATURED) continue;
    Object.assign(result, { action: 'error', changes: [], patch: undefined, product: undefined });
    result.errors.push(`The homepage can feature only ${MAX_FEATURED} products`);
  }

  const unused = [...subLines].filter(([group]) => !used.has(group)).flatMap(([, lines]) => lines.map((l) => l.values.get('sku') ?? ''));
  const skus = [...new Set(unused.filter(Boolean))];
  const notes = skus.length > 0 ? [`Sub-items sheet: the lines of ${skus.join(', ')} are not used, because ${skus.length === 1 ? `${skus[0]} is` : 'they are'} not on the Products sheet.`] : [];
  return { rows: planned, notes };
}

function planDelete(result: EditRow, current: CurrentProduct | undefined, canDelete: boolean) {
  if (!current) result.errors.push('This product is not in the CMS, so it cannot be deleted');
  else if (!canDelete) result.errors.push('Only an Admin or Super Admin can delete products');
  else if (current._count?.invoiceItems) result.errors.push('This product is on a bill, so it cannot be deleted. Set its Status to Inactive to hide it');
  else if (current._count?.jewelleryPieces) result.errors.push('This product has a tagged piece, so it cannot be deleted. Set its Status to Inactive to hide it');
  if (result.errors.length > 0) return;
  result.action = 'delete';
  result.existingId = current!.id;
  result.name = current!.name;
}

/** Returns the homepage choice when this line changes it */
function planUpdate(
  result: EditRow,
  current: CurrentProduct,
  cells: Map<string, string>,
  subLines: SheetLine[] | null,
  ctx: ImportContext,
  bySku: Map<string, CurrentProduct>,
  newPhotos: number,
): boolean | undefined {
  const { errors, warnings } = result;
  const before = productCells(current, ctx);
  const { item: beforeItem, unfit } = sheetItem(current);
  const attributeKeys = [...new Set([...before.keys(), ...cells.keys()].filter((k) => k.startsWith(ATTRIBUTE_PREFIX)))];
  const changed = new Map<string, string>();

  for (const key of [...PRODUCT_COLUMNS.map((c) => c.key), ...attributeKeys]) {
    const raw = cells.get(key);
    if (raw === undefined || READ_ONLY.has(key) || key === 'action' || ITEM_KEYS.includes(key)) continue;
    const clear = raw.toUpperCase() === CLEAR;
    if (clear && NOT_CLEARABLE.has(key)) {
      errors.push(`${label(key)} cannot be empty`);
      continue;
    }
    const own = key.startsWith(ATTRIBUTE_PREFIX) ? ([...before.keys()].find((k) => k.startsWith(ATTRIBUTE_PREFIX) && simple(k) === simple(key)) ?? key) : key;
    const value = clear ? '' : raw;
    if (canonical(own, value, ctx) !== canonical(own, before.get(own) ?? '', ctx)) changed.set(own, value);
  }
  // Another category: a subcategory of the old one no longer fits, unless the sheet names a new one
  if (changed.has('category') && !changed.has('subcategory') && before.get('subcategory')) changed.set('subcategory', '');

  const item = readItem(beforeItem, cells, subLines, errors);
  if (hasDiamond(beforeItem) || hasDiamond(item)) for (const key of DIAMOND_KEYS) changed.delete(key);

  const merged = (key: string) => (changed.has(key) ? changed.get(key)! : (before.get(key) ?? ''));
  const touched = (key: string) => changed.has(key);
  const details = checkDetails(merged, touched, attributeKeys, ctx, bySku, current.id, current, errors, warnings);

  const tags = Object.fromEntries(TAG_KEYS.map((k) => [k, tagValueOf(k, merged(k))])) as unknown as TagDetails;
  errors.push(...tagProblems(tags));
  const name = tidy(merged('name')).replace(/\s+/g, ' ') || [tags.item, tags.sub_item].map((t) => t.trim()).filter(Boolean).join(' ');
  if (touched('name') && !name) errors.push('Name on website cannot be empty while Item is empty');
  if (touched('sku')) {
    const owner = ctx.existing.get(merged('sku').trim());
    if (owner && owner.id !== current.id) errors.push(`Tag No ${merged('sku')} is already used by ${owner.is_deleted ? 'a deleted product' : 'another product'}`);
  }

  const tableChanged = !sameItem(beforeItem, item);
  if (tableChanged) {
    const weighed = (i: ItemPart) => JSON.stringify([i.material, i.purity.trim().toUpperCase(), Number(i.gross) || 0, i.subItems.map((s) => [s.type, s.less, Number(s.weight) || 0])]);
    if (unfit) errors.push(`The price details of this product have parts this Excel cannot show (${unfit}). Change them on the Edit Product screen.`);
    else if (current.jewelleryPieces.length > 0 && weighed(beforeItem) !== weighed(item)) {
      errors.push('This product has a tagged piece. Change its metal, purity or weights in the Barcode Department');
    } else errors.push(...itemProblems(item), ...purityProblems(item));
  }
  if (errors.length > 0) return undefined;

  result.changes = [...changed].map(([key, value]) => ({ key, label: label(key), from: before.get(key) ?? '', to: value }));
  if (tableChanged) result.changes.push(...itemChanges(beforeItem, item));
  if (newPhotos > 0) {
    result.changes.push({ key: 'images', label: 'Photos', from: `${current.images.length}`, to: `${newPhotos} new, replacing the old ones` });
    if (touched('website_photos')) warnings.push('The photos in the ZIP replace the Website Photos column of this product');
  }
  result.existingId = current.id;
  result.name = current.name;
  result.sku = current.sku;
  if (result.changes.length === 0) {
    result.action = 'unchanged';
    result.warnings = [];
    return undefined;
  }
  result.action = 'update';
  if (touched('sku')) warnings.push(`The Tag No changes to ${merged('sku')}. Photos and Excel files named with the old Tag No will no longer match`);
  const downloaded = Date.parse(cells.get('last_changed') ?? '');
  result.stale = Number.isFinite(downloaded) && current.updated_at.getTime() > downloaded;
  if (result.stale) warnings.push('This product was changed in the CMS after you downloaded the Excel. Replacing may bring back old values');

  const { checked } = details;
  const patch: ProductPatch = { fields: {}, metadata: {}, removeMetadata: [], attributes: {} };
  const { fields } = patch;
  for (const [key, value] of changed) {
    if ((TAG_KEYS as string[]).includes(key)) {
      const column = TAG_COLUMNS[key as keyof TagDetails];
      const text = tagValueOf(key as keyof TagDetails, value);
      // Emptied: kept empty when the first ERP import has a value, or that one would come back
      if (text || (ERP_VALUE[key as keyof TagDetails] ?? '') in ((current.metadata ?? {}) as object)) patch.metadata[column] = text;
      else patch.removeMetadata.push(column);
    } else if (key === 'sku') fields.sku = value.trim();
    else if (key === 'name') fields.name = name;
    else if (['brand', 'short_description', 'description'].includes(key)) fields[key] = tidy(value) || null;
    else if (key === 'keywords') fields.keywords = checked.keywords ?? [];
    else if (key === 'category' || key === 'subcategory') fields.category_id = checked.category?.id ?? null;
    else if (key === 'collection') fields.collection_id = checked.collectionId ?? null;
    else if (key === 'product_type') fields.product_type = checked.productType ?? 'JEWELLERY';
    else if (key === 'status') fields.status = checked.status;
    else if (key === 'is_featured') fields.is_featured = checked.isFeatured;
    else if (key === 'on_website_app') fields.on_website_app = details.onWebsite;
    else if (key === 'sold_out_display') fields.sold_out_display = details.soldOut || null;
    else if (key === 'stores') patch.branchIds = merged('stores') ? (checked.branchIds ?? []) : [];
    else if (key === 'recommended') patch.recommendedIds = details.recommendedIds ?? [];
    else if (key === 'system_photos') fields.system_photos = linksOf(value);
    else if (key === 'website_photos') patch.images = linksOf(value);
    else if (key.startsWith(ATTRIBUTE_PREFIX) && !value.trim()) {
      const def = sheetAttributeKey(current, key);
      if (def) patch.attributes[def] = null;
    }
  }
  if ([...changed.keys()].some((k) => k.startsWith(ATTRIBUTE_PREFIX))) Object.assign(patch.attributes, checked.attributes);
  if (tableChanged) {
    // Price details are one unit: written again as a whole from the item as it is after this change
    patch.components = itemComponents(item) as unknown as Array<Record<string, unknown>>;
    fields.gross_weight = Number(item.gross) || 0;
    fields.net_weight = Math.max(netWeight(item), 0);
  }
  result.patch = patch;
  return touched('is_featured') ? checked.isFeatured : undefined;
}

/** The key of a filter attribute of the product's category, from its column */
function sheetAttributeKey(current: CurrentProduct, column: string): string | undefined {
  const schema = (current.category?.attribute_schema ?? []) as Array<{ key: string; label: string }>;
  const wanted = simple(column.slice(ATTRIBUTE_PREFIX.length));
  return (Array.isArray(schema) ? schema : []).find((a) => simple(a.key) === wanted || simple(a.label) === wanted)?.key;
}

function planCreate(
  result: EditRow,
  cells: Map<string, string>,
  subLines: SheetLine[] | null,
  ctx: ImportContext,
  bySku: Map<string, CurrentProduct>,
  usedSlugs: Map<string, string>,
  lookalikes: Map<string, string>,
  hadId: boolean,
): boolean | undefined {
  const { errors, warnings, sku } = result;
  for (const [key, value] of cells) if (value.toUpperCase() === CLEAR) cells.delete(key);
  const value = (key: string) => cells.get(key) ?? '';
  const tags = Object.fromEntries(TAG_KEYS.map((k) => [k, tagValueOf(k, value(k))])) as unknown as TagDetails;
  const name = tidy(value('name')).replace(/\s+/g, ' ') || [tags.item, tags.sub_item].filter(Boolean).join(' ');
  result.name = name;
  if (!name) errors.push('Item or Name on website is missing');
  if (hadId) warnings.push('The product of this line is no longer in the CMS, so it is added as a new product');

  const start: ItemPart = { material: 'GOLD', purity: '', gross: '', labour_type: 'PERCENT', labour_percent: '', labour_fixed: '', labour_per_gram: '', subItems: [] };
  const item = readItem(start, cells, subLines ?? [], errors);
  if (hasDiamond(item)) for (const key of DIAMOND_KEYS) tags[key] = '';
  errors.push(...tagProblems(tags));
  errors.push(...itemProblems(item), ...purityProblems(item));
  const attributeKeys = [...cells.keys()].filter((k) => k.startsWith(ATTRIBUTE_PREFIX));
  const details = checkDetails(value, (key) => cells.has(key), attributeKeys, ctx, bySku, undefined, undefined, errors, warnings);
  const { checked } = details;

  const owner = ctx.existing.get(sku); // only a deleted product can still own the Tag No here
  let slug: string | undefined;
  if (!owner && sku && name) {
    const made = newSlug(undefined, name, sku, usedSlugs);
    slug = made.slug;
    if (made.error) errors.push(made.error);
    else if (made.warning) warnings.push(made.warning);
  }
  if (errors.length > 0) return undefined;
  if (slug) usedSlugs.set(slug, sku);
  const net = netWeight(item);
  const key = lookalikeKey(name, item.material, item.purity, net);
  const twin = key && lookalikes.get(key);
  if (twin) warnings.push(`This looks like the same item as Tag No ${twin} (same name, metal, purity and weight)`);
  else if (key) lookalikes.set(key, sku);
  if (owner) warnings.push('This Tag No was deleted before. The product is brought back with the details of this line and its old photos');

  const fields: Record<string, unknown> = {
    name,
    keywords: checked.keywords ?? [],
    status: checked.status ?? 'ACTIVE',
    is_featured: checked.isFeatured ?? false,
    product_type: checked.productType ?? 'JEWELLERY',
    on_website_app: details.onWebsite ?? false,
    gross_weight: Number(item.gross),
    net_weight: Math.max(net, 0),
    system_photos: linksOf(value('system_photos')),
  };
  const optional: Record<string, unknown> = {
    description: tidy(value('description')) || undefined,
    short_description: tidy(value('short_description')) || undefined,
    brand: tidy(value('brand')) || undefined,
    category_id: checked.category?.id,
    collection_id: checked.collectionId,
    sold_out_display: details.soldOut || undefined,
  };
  for (const [k, v] of Object.entries(optional)) if (v !== undefined) fields[k] = v;

  result.action = 'create';
  result.existingId = owner?.id;
  result.restores = Boolean(owner);
  result.product = {
    fields,
    slug,
    metadata: Object.fromEntries(TAG_KEYS.filter((k) => tags[k]).map((k) => [TAG_COLUMNS[k], tags[k]])),
    ...(Object.keys(checked.attributes).length ? { attributes: checked.attributes } : {}),
    branchIds: checked.branchIds,
    components: itemComponents(item) as unknown as Array<Record<string, unknown>>,
    images: linksOf(value('website_photos')),
    recommendedIds: details.recommendedIds ?? [],
  };
  return fields.is_featured === true ? true : undefined;
}
