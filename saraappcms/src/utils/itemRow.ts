/**
 * One item of the item table: its weights, labour, sub-items, the price details made from it, its checks, and how a
 * saved product becomes such a row. Used by Add Multiple Products and Edit Product in the CMS, and by the product
 * Excel on the server.
 *
 * Kept in two identical copies: saraappcms/src/utils/itemRow.ts and saraappbackend/src/products/item-row.ts.
 * Change both (a CMS test fails when they differ). No imports, so it builds in both projects.
 */

export type LabourType = 'PERCENT' | 'FIXED' | 'PER_GRAM';
export type SubItemType = 'STONE' | 'DIAMOND' | 'OTHER';

export interface SubItem {
  key: string;
  type: SubItemType;
  name: string;
  /** Diamond only; empty = Standard */
  quality: string;
  /** Taken off the gross weight to get the net weight */
  less: boolean;
  /** Grams, or carat for a diamond */
  weight: string;
  amount: string;
  labour: string;
}

/** The priced part of a row: the item line and its sub-items. Numbers are kept as typed. */
export interface ItemPart {
  material: string;
  purity: string;
  gross: string;
  labour_type: LabourType;
  labour_percent: string;
  labour_fixed: string;
  labour_per_gram: string;
  /** Purity Fixed: the price of the item including GST, as typed */
  fixed_price?: string;
  subItems: SubItem[];
}

/** Purity of an item sold at a set price including GST, instead of by weight × Live Rate */
export const FIXED = 'FIXED';
export const isFixed = (item: Pick<ItemPart, 'purity'>) => item.purity.trim().toUpperCase() === FIXED;

export interface TagDetails {
  huid: string;
  item: string;
  sub_item: string;
  size: string;
  design_code: string;
  counter: string;
  tag_date: string;
  vch_no: string;
  vch_date: string;
  center: string;
  pcs: string;
  /** Only information: the labour of the price is the item row's own */
  labour_rate: string;
  oth_gold_wt: string;
  di_pcs: string;
  /** Carat. Used until the item has a Diamond sub-item, as is di_amt */
  di_wt: string;
  di_amt: string;
  cost_mrp: string;
  mrp: string;
}

/** Tag details are stored in the product's metadata under the ERP sheet's column names. */
export const TAG_COLUMNS: Record<keyof TagDetails, string> = {
  huid: 'HUID',
  item: 'Item',
  sub_item: 'Sub Item Name',
  size: 'Size',
  design_code: 'Design Code',
  counter: 'Cntr Name',
  tag_date: 'Tag Gen. Date',
  vch_no: 'Vch No',
  vch_date: 'Vch Date',
  center: 'Center Name',
  pcs: 'Pcs',
  labour_rate: 'Tag Labour Rate',
  oth_gold_wt: 'Oth Gold Wt',
  di_pcs: 'Di. Pcs',
  di_wt: 'Tag Di. Wt',
  di_amt: 'Di. Amt',
  cost_mrp: 'Cost MRP',
  mrp: 'MRP',
};

/**
 * Columns of the first ERP import that Price Setup and the website read, so a value typed here has a column of its own.
 * Until there is one (an empty one counts too) the ERP's value is shown.
 */
export const ERP_VALUE: Partial<Record<keyof TagDetails, string>> = { labour_rate: 'Labour Rate', di_wt: 'Di. Wt' };

/** Tag details that hold a number, with their names */
export const TAG_NUMBERS: Partial<Record<keyof TagDetails, string>> = {
  pcs: 'Pcs',
  labour_rate: 'Labour Rate',
  oth_gold_wt: 'Oth Gold Wt',
  di_pcs: 'Di. Pcs',
  di_wt: 'Di. Wt',
  di_amt: 'Di. Amt',
  cost_mrp: 'Cost MRP',
  mrp: 'MRP',
};

export const BLANK_TAGS = Object.fromEntries(Object.keys(TAG_COLUMNS).map((key) => [key, ''])) as unknown as TagDetails;

/** A price line as it is saved with a product. */
export interface SavedComponent {
  component_type: string;
  material?: string | null;
  purity?: string | null;
  weight?: number | null;
  weight_unit?: string | null;
  rate_source?: string | null;
  fixed_charge?: number | null;
  percentage_charge?: number | null;
  per_gram_charge?: number | null;
  labour_amount?: number | null;
  labour_type?: string | null;
  metadata?: unknown;
  id?: string;
  created_at?: string | Date;
}

export interface SavedProduct {
  gross_weight?: number | null;
  net_weight?: number | null;
  metadata?: unknown;
  components?: SavedComponent[] | null;
}

/** Less weight that no sub-item explains is shown as a sub-item with this name. */
export const LESS_WT = 'LESS WT';
export const CARAT_IN_GRAMS = 0.2;
export const LABOUR_FIELD: Record<LabourType, 'labour_percent' | 'labour_fixed' | 'labour_per_gram'> = {
  PERCENT: 'labour_percent',
  FIXED: 'labour_fixed',
  PER_GRAM: 'labour_per_gram',
};
const METALS = ['GOLD', 'SILVER', 'PLATINUM'];
const SUB_TYPES: SubItemType[] = ['STONE', 'DIAMOND', 'OTHER'];
/** Weights closer than this are the same */
const TOLERANCE = 0.0005;

/** Random, because rows also come back from a saved draft */
export const newKey = () => Math.random().toString(36).slice(2, 12);

export const blankSubItem = (): SubItem => ({ key: newKey(), type: 'STONE', name: '', quality: '', less: true, weight: '', amount: '', labour: '' });

const num = (v: string) => (v.trim() === '' ? 0 : Number(v) || 0);
const optional = (v: string) => (v.trim() === '' ? undefined : Number(v));
const grams = (v: number) => Math.round(v * 1000) / 1000;
const isBad = (v: string) => v.trim() !== '' && !(Number.isFinite(Number(v)) && Number(v) >= 0);
const text = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const show = (v: number, decimals: number) => String(Math.round(v * 10 ** decimals) / 10 ** decimals);
const valueOf = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
const positive = (v: unknown) => {
  const n = valueOf(v);
  return n !== null && n > 0 ? n : null;
};
const objectOf = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
/** Without nothing in it: keys of undefined are left out */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/** The value typed for the chosen labour type */
export const labourOf = (item: ItemPart) => item[LABOUR_FIELD[item.labour_type]];

/** The name a sub-item is saved under */
const labelOf = (s: SubItem) => s.name.trim() || (s.type === 'DIAMOND' ? 'DIAMOND' : '');
const gramsOf = (s: SubItem) => num(s.weight) * (s.type === 'DIAMOND' ? CARAT_IN_GRAMS : 1);

export const lessWeight = (item: Pick<ItemPart, 'subItems'>) => grams(item.subItems.reduce((sum, s) => sum + (s.less ? gramsOf(s) : 0), 0));
export const netWeight = (item: Pick<ItemPart, 'gross' | 'subItems'>) => grams(num(item.gross) - lessWeight(item));

export const hasDiamond = (item: Pick<ItemPart, 'subItems'>) => item.subItems.some((s) => s.type === 'DIAMOND');

/** Di. Wt (carat), and the weight and amount of the stones and other parts, LESS WT included */
export function subItemTotals(item: Pick<ItemPart, 'subItems'>): { di_wt: number; oth_item_wt: number; oth_item_amt: number } {
  const sum = (diamond: boolean, field: 'weight' | 'amount') => item.subItems.reduce((t, s) => t + ((s.type === 'DIAMOND') === diamond ? num(s[field]) : 0), 0);
  return { di_wt: grams(sum(true, 'weight')), oth_item_wt: grams(sum(false, 'weight')), oth_item_amt: Math.round(sum(false, 'amount') * 100) / 100 };
}

/** What is wrong with the numbers of the tag details */
export const tagProblems = (tags: TagDetails): string[] =>
  Object.entries(TAG_NUMBERS).flatMap(([key, name]) => (isBad(tags[key as keyof TagDetails]) ? [`${name} must be a number`] : []));

/**
 * Price lines in the form the pricing engine reads. The metal rate itself is never saved: it comes from Live Rates.
 * A Fixed item has no labour line: its metal line carries the price including GST in fixed_charge.
 */
export function itemComponents(item: ItemPart): SavedComponent[] {
  const parts = item.subItems.map((s, i): SavedComponent => {
    const metadata = { label: labelOf(s), less: s.less, n: i + 1 };
    const shared = { weight: optional(s.weight), labour_type: 'FIXED', labour_amount: optional(s.labour), metadata };
    return s.type === 'DIAMOND'
      ? clean({ component_type: 'DIAMOND', material: 'DIAMOND', purity: s.quality.trim() || undefined, ...shared, weight_unit: 'CT', rate_source: 'DIAMOND' })
      : clean({ component_type: s.type, ...shared, weight_unit: 'GM', fixed_charge: optional(s.amount) });
  });
  if (isFixed(item)) {
    const weight = Math.max(netWeight(item), 0);
    const price = optional(item.fixed_price ?? '');
    return [clean({ component_type: 'METAL', material: item.material, purity: FIXED, weight, weight_unit: 'GM', rate_source: `${item.material}_${FIXED}`, fixed_charge: price }), ...parts];
  }
  const purity = item.purity.trim();
  const base = { material: item.material, purity, weight: Math.max(netWeight(item), 0), weight_unit: 'GM' };
  const labour = labourOf(item);
  const metal: SavedComponent =
    item.labour_type === 'PER_GRAM'
      ? { component_type: 'METAL', ...base, rate_source: `${item.material}_${purity}` }
      : clean({
          component_type: 'METAL',
          ...base,
          rate_source: `${item.material}_${purity}`,
          labour_type: item.labour_type,
          ...(item.labour_type === 'PERCENT' ? { percentage_charge: optional(labour) } : { labour_amount: optional(labour) }),
        });
  const making: SavedComponent[] =
    item.labour_type === 'PER_GRAM' && labour.trim() !== ''
      ? [{ component_type: 'MAKING', ...base, per_gram_charge: Number(labour), percentage_charge: 0, fixed_charge: 0 }]
      : // A typed 0 means no labour at all; without this line the Pricing Rules would add theirs
        labour.trim() !== '' && Number(labour) === 0
        ? [{ component_type: 'MAKING', ...base, percentage_charge: 0, fixed_charge: 0 }]
        : [];
  return [metal, ...making, ...parts];
}

/** What is wrong with the priced part of a row, in words for the person who typed it. */
export function itemProblems(item: ItemPart): string[] {
  const problems: string[] = [];
  if (isFixed(item)) {
    // The price is typed; a weight is optional and only kept for stock
    const price = item.fixed_price ?? '';
    if (isBad(price)) problems.push('Price including GST must be a number');
    else if (num(price) <= 0) problems.push('Enter the price including GST');
    if (isBad(item.gross)) problems.push('Gross Wt must be a number');
    else if (num(item.gross) > 0 && netWeight(item) <= 0) problems.push('Sub-items weigh as much as the gross weight or more');
  } else {
    if (!item.purity.trim()) problems.push('Purity is missing');
    if (isBad(item.gross)) problems.push('Gross Wt must be a number');
    else if (num(item.gross) <= 0) problems.push('Gross weight is missing');
    else if (netWeight(item) <= 0) problems.push('Sub-items weigh as much as the gross weight or more');
    const labour = labourOf(item);
    if (isBad(labour)) problems.push('Labour must be a number');
    // Without an amount the default making charge would be used, and that one follows the Live Rate
    else if (item.labour_type === 'FIXED' && num(labour) <= 0) problems.push('Enter the Fixed labour in rupees');
    else if (item.labour_type === 'PER_GRAM' && num(labour) <= 0) problems.push('Enter the labour in rupees per gram');
  }
  item.subItems.forEach((s, i) => {
    const n = i + 1;
    const wrong = (['weight', 'amount', 'labour'] as const).filter((f) => isBad(s[f]));
    for (const field of wrong) problems.push(`Sub-item ${n}: ${field.charAt(0).toUpperCase()}${field.slice(1)} must be a number`);
    if (s.type === 'DIAMOND' && !wrong.includes('weight') && num(s.weight) <= 0) problems.push(`Sub-item ${n}: enter the diamond weight in carat`);
    else if (s.type !== 'DIAMOND' && !s.name.trim()) problems.push(`Sub-item ${n}: enter the name`);
  });
  return problems;
}

/** The same price details would be saved: keys, spelling of numbers and the unused labour types do not count. */
export function sameItem(a: ItemPart, b: ItemPart): boolean {
  const word = (v: string) => v.trim().toUpperCase().replace(/\s+/g, '');
  const typed = (v: string) => (v.trim() === '' ? '' : String(num(v)));
  if (word(a.material) !== word(b.material) || word(a.purity) !== word(b.purity) || num(a.gross) !== num(b.gross)) return false;
  // A Fixed item has its price instead of labour
  if (isFixed(a) ? typed(a.fixed_price ?? '') !== typed(b.fixed_price ?? '') : a.labour_type !== b.labour_type || typed(labourOf(a)) !== typed(labourOf(b))) {
    return false;
  }
  if (a.subItems.length !== b.subItems.length) return false;
  return a.subItems.every((s, i) => {
    const t = b.subItems[i];
    const diamond = s.type === 'DIAMOND';
    return (
      s.type === t.type &&
      labelOf(s) === labelOf(t) &&
      s.less === t.less &&
      num(s.weight) === num(t.weight) &&
      num(s.labour) === num(t.labour) &&
      (diamond ? word(s.quality) === word(t.quality) : num(s.amount) === num(t.amount))
    );
  });
}

/** "15/11/2025", "15-11-2025" or an Excel day number as 2025-11-15; anything else as it was saved. */
function isoDate(value: unknown): string {
  const raw = text(value);
  const serial = valueOf(value);
  if (serial !== null && serial > 20000 && serial < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(serial) * 86_400_000).toISOString().slice(0, 10);
  const day = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:\s.*)?$/.exec(raw);
  if (day) {
    const date = new Date(Date.UTC(Number(day[3]), Number(day[2]) - 1, Number(day[1])));
    if (date.getUTCDate() === Number(day[1]) && date.getUTCMonth() === Number(day[2]) - 1) return date.toISOString().slice(0, 10);
  }
  return /^\d{4}-\d{2}-\d{2}/.test(raw) ? raw.slice(0, 10) : raw;
}

/** "₹ 1,25,000" as 125000 */
export const plainNumber = (value: unknown) => text(value).replace(/[,₹\s]/g, '');

/** An Excel error the ERP sheet was saved with, such as #N/A */
const isExcelError = (value: unknown) => /^#(N\/A|REF!|VALUE!|NAME\?|DIV\/0!|NUM!|NULL!)$/i.test(text(value));

export function tagDetailsOf(metadata: unknown): TagDetails {
  const meta = objectOf(metadata);
  const details = Object.fromEntries(Object.entries(TAG_COLUMNS).map(([key, column]) => [key, text(meta[column])])) as unknown as TagDetails;
  details.tag_date = isoDate(meta[TAG_COLUMNS.tag_date]);
  details.vch_date = isoDate(meta[TAG_COLUMNS.vch_date]);
  for (const key of ['vch_no', 'vch_date', 'center'] as const) if (isExcelError(details[key])) details[key] = '';
  for (const key of Object.keys(TAG_NUMBERS) as Array<keyof TagDetails>) {
    const erp = ERP_VALUE[key];
    const n = valueOf(plainNumber(meta[TAG_COLUMNS[key]] ?? (erp ? meta[erp] : undefined)));
    details[key] = n !== null && n >= 0 ? show(n, 3) : '';
  }
  return details;
}

const metalName = (value: unknown) => {
  const v = text(value).toUpperCase().replace(/S$/, '');
  return METALS.includes(v) ? v : '';
};

/**
 * A saved product as an item row, without changing its price: labour saved on a separate making line becomes the
 * matching labour type, and less weight that no sub-item explains becomes a LESS WT sub-item.
 * `unfit` says which saved price details the row cannot show; such a row must not be saved over them unasked.
 */
export function itemFromSaved(
  product: SavedProduct,
  /** What is known of the product elsewhere (its ERP columns): used where the product itself has nothing */
  fallback: { material?: string | null; purity?: string | null; gross?: number | null; net?: number | null } = {},
): { item: ItemPart; unfit: string | null } {
  const meta = objectOf(product.metadata);
  const position = (c: SavedComponent) => valueOf(objectOf(c.metadata).n) ?? Infinity;
  const time = (c: SavedComponent) => (c.created_at ? new Date(c.created_at).getTime() || 0 : 0);
  const components = [...(product.components ?? [])].sort(
    (a, b) => position(a) - position(b) || time(a) - time(b) || text(a.id).localeCompare(text(b.id)),
  );
  const typeOf = (c: SavedComponent) => text(c.component_type).toUpperCase();
  const reasons: string[] = [];
  const metals = components.filter((c) => typeOf(c) === 'METAL');
  const makings = components.filter((c) => typeOf(c) === 'MAKING' || typeOf(c) === 'MAKING_CHARGE');
  const parts = components.filter((c) => (SUB_TYPES as string[]).includes(typeOf(c)));
  const strange = components.filter((c) => !['METAL', 'MAKING', 'MAKING_CHARGE', ...SUB_TYPES].includes(typeOf(c)));
  if (metals.length > 1) reasons.push(`it has ${metals.length} metal lines`);
  if (metals.length === 0 && components.length > 0) reasons.push('it has no metal line');
  if (strange.length > 0) reasons.push(`it has a ${text(strange[0].component_type)} line`);

  // Metal and purity: from the metal line, else its rate name (GOLD_22K), else what is known of the product
  const metal = metals[0];
  const [rateMetal, ...ratePurity] = text(metal?.rate_source).toUpperCase().split(/[_\s-]+/);
  const material = metal ? metalName(metal.material) || metalName(rateMetal) : metalName(fallback.material) || metalName(text(meta['Metal']).split(/[,/+&]/)[0]);
  if (metal && !material) reasons.push(`its metal is ${text(metal.material) || 'not set'}`);
  if (metal && metal.weight && !['', 'GM', 'G', 'GRAM', 'GRAMS'].includes(text(metal.weight_unit).toUpperCase())) reasons.push('its metal weight is not in grams');
  const purity = (text(metal?.purity) || (metal && ratePurity.join('-')) || text(fallback.purity) || text(meta['Purity'])).toUpperCase();

  // Labour: on the metal line (% or Rs) or on a making line (%, Rs per gram or Rs)
  const metalType = text(metal?.labour_type).toUpperCase() || 'PERCENT';
  const metalPercent = metal && metalType === 'PERCENT' ? (valueOf(metal.percentage_charge) ?? 0) : 0;
  const metalFixed = metal && metalType === 'FIXED' ? (valueOf(metal.labour_amount) ?? 0) : 0;
  const making = makings[0];
  const [makingPercent, perGram, makingFixed] = [making?.percentage_charge, making?.per_gram_charge, making?.fixed_charge].map((v) => valueOf(v) ?? 0);
  if (makings.length > 1 || [metalPercent, metalFixed, makingPercent, perGram, makingFixed].filter((v) => v !== 0).length > 1) {
    reasons.push('its labour is saved in more than one part');
  }
  const labour: Pick<ItemPart, 'labour_type' | 'labour_percent' | 'labour_fixed' | 'labour_per_gram'> = {
    labour_type: metalType === 'FIXED' ? 'FIXED' : 'PERCENT',
    labour_percent: '',
    labour_fixed: '',
    labour_per_gram: '',
  };
  if (metalFixed || makingFixed) Object.assign(labour, { labour_type: 'FIXED', labour_fixed: show(metalFixed || makingFixed, 2) });
  else if (perGram) Object.assign(labour, { labour_type: 'PER_GRAM', labour_per_gram: show(perGram, 2) });
  else if (metalPercent || makingPercent) Object.assign(labour, { labour_type: 'PERCENT', labour_percent: show(metalPercent || makingPercent, 2) });
  else if (making) Object.assign(labour, { labour_type: 'PERCENT', labour_percent: '0' }); // a making line of zeros: no labour

  // Sub-items; whether one is taken off the gross weight is saved, or else follows from the weights
  const known: Array<boolean | null> = [];
  const subItems = parts.map((c): SubItem => {
    const type = typeOf(c) as SubItemType;
    const m = objectOf(c.metadata);
    const unit = text(c.weight_unit).toUpperCase() || (type === 'DIAMOND' ? 'CT' : 'GM');
    const weight = valueOf(c.weight);
    if (weight && type !== 'DIAMOND' && unit === 'CT') reasons.push('a stone or other sub-item is weighed in carat');
    if (weight && type === 'DIAMOND' && unit !== 'CT') reasons.push('a diamond is weighed in grams');
    if (text(c.labour_type).toUpperCase() === 'PERCENT' && valueOf(c.percentage_charge)) reasons.push('a sub-item has its labour as a %');
    known.push(typeof m.less === 'boolean' ? m.less : null);
    const quality = text(c.purity).toUpperCase();
    const amount = valueOf(c.fixed_charge);
    const typedLabour = text(c.labour_type).toUpperCase() !== 'PERCENT' ? valueOf(c.labour_amount) : null;
    return {
      key: newKey(),
      type,
      name: text(m.label) || type,
      quality: type === 'DIAMOND' && quality !== 'STANDARD' ? quality : '',
      less: false,
      weight: weight === null ? '' : show(weight, 3),
      amount: type !== 'DIAMOND' && amount ? show(amount, 2) : '',
      labour: typedLabour ? show(typedLabour, 2) : '',
    };
  });

  // Weights: the metal line's weight is what the price uses. Weights known elsewhere that do not agree are left out.
  const net = positive(metal?.weight) ?? positive(product.net_weight) ?? (components.length === 0 ? positive(fallback.net) : null);
  const savedGross = positive(product.gross_weight);
  let gross = savedGross ?? positive(fallback.gross);
  if (gross !== null && net !== null && net > gross + TOLERANCE && (savedGross === null || components.length === 0)) gross = null;
  subItems.forEach((s, i) => (s.less = known[i] === true));
  let grossText = gross === null ? '' : show(gross, 3);
  if (gross !== null && net !== null) {
    let room = gross - net - lessWeight({ subItems });
    subItems.forEach((s, i) => {
      if (known[i] !== null) return;
      const w = gramsOf(s);
      if (w > 0 && w <= room + TOLERANCE) {
        s.less = true;
        room -= w;
      }
    });
    if (room > TOLERANCE) subItems.push({ key: newKey(), type: 'OTHER', name: LESS_WT, quality: '', less: true, weight: show(room, 3), amount: '', labour: '' });
    else if (room < -TOLERANCE) reasons.push('its net weight is more than the gross weight minus the sub-items');
  } else if (net !== null) {
    grossText = show(net + lessWeight({ subItems }), 3);
  } else {
    subItems.forEach((s, i) => (s.less = known[i] ?? true));
  }

  // A Fixed metal line keeps the price including GST in fixed_charge
  const fixedPrice = purity === FIXED ? positive(metal?.fixed_charge) : null;
  return {
    item: { material: material || 'GOLD', purity, gross: grossText, ...labour, ...(purity === FIXED ? { fixed_price: fixedPrice === null ? '' : show(fixedPrice, 2) } : {}), subItems },
    unfit: reasons.length > 0 ? [...new Set(reasons)].join('; ') : null,
  };
}
