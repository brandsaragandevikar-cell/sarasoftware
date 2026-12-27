import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  BLANK_TAGS,
  LESS_WT,
  blankSubItem,
  hasDiamond,
  itemComponents,
  itemFromSaved,
  itemProblems,
  lessWeight,
  netWeight,
  sameItem,
  subItemTotals,
  tagDetailsOf,
  tagProblems,
  type ItemPart,
  type SavedComponent,
  type SubItem,
} from '../src/utils/itemRow.ts';

const sub = (extra: Partial<SubItem> = {}): SubItem => ({ ...blankSubItem(), ...extra });
const item = (extra: Partial<ItemPart> = {}): ItemPart => ({
  material: 'GOLD',
  purity: '22K',
  gross: '5.5',
  labour_type: 'PERCENT',
  labour_percent: '',
  labour_fixed: '',
  labour_per_gram: '',
  subItems: [],
  ...extra,
});
const metal = (extra: Partial<SavedComponent> = {}): SavedComponent => ({ component_type: 'METAL', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', rate_source: 'GOLD_22K', ...extra });

describe('weights', () => {
  it('net weight is gross minus the sub-items with Less from net, diamonds in carat x 0.2', () => {
    const row = item({
      subItems: [sub({ name: 'SPRING', weight: '0.7' }), sub({ type: 'DIAMOND', weight: '0.5' }), sub({ name: 'THREAD', weight: '1', less: false })],
    });
    assert.equal(lessWeight(row), 0.8);
    assert.equal(netWeight(row), 4.7);
  });
});

describe('itemComponents', () => {
  it('puts % of Amount labour on the metal line', () => {
    assert.deepEqual(itemComponents(item({ labour_percent: '12', subItems: [sub({ name: 'SPRING', weight: '0.7' })] }))[0], {
      ...metal(),
      labour_type: 'PERCENT',
      percentage_charge: 12,
    });
  });

  it('puts Fixed labour on the metal line as rupees', () => {
    const [line] = itemComponents(item({ labour_type: 'FIXED', labour_fixed: '1500' }));
    assert.deepEqual([line.labour_type, line.labour_amount, line.percentage_charge], ['FIXED', 1500, undefined]);
  });

  it('saves Per gram labour as a making line in rupees per gram', () => {
    const lines = itemComponents(item({ gross: '4.8', labour_type: 'PER_GRAM', labour_per_gram: '450' }));
    assert.deepEqual(lines, [
      metal(),
      { component_type: 'MAKING', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', per_gram_charge: 450, percentage_charge: 0, fixed_charge: 0 },
    ]);
  });

  it('saves a typed 0 as a making line of zeros, so no labour is added', () => {
    const lines = itemComponents(item({ gross: '4.8', labour_percent: '0' }));
    assert.equal(lines.length, 2);
    assert.deepEqual(lines[1], { component_type: 'MAKING', material: 'GOLD', purity: '22K', weight: 4.8, weight_unit: 'GM', percentage_charge: 0, fixed_charge: 0 });
  });

  it('adds no labour when none is typed', () => {
    assert.deepEqual(itemComponents(item({ gross: '4.8' })), [{ ...metal(), labour_type: 'PERCENT' }]);
  });

  it('keeps the label, Less from net and position of every sub-item', () => {
    const [, spring, diamond] = itemComponents(
      item({ subItems: [sub({ name: ' SPRING ', weight: '0.7', amount: '5000', labour: '50' }), sub({ type: 'DIAMOND', weight: '0.25', quality: 'VS-GH', less: false })] }),
    );
    assert.deepEqual(spring, { component_type: 'STONE', weight: 0.7, weight_unit: 'GM', fixed_charge: 5000, labour_type: 'FIXED', labour_amount: 50, metadata: { label: 'SPRING', less: true, n: 1 } });
    assert.deepEqual(diamond, {
      component_type: 'DIAMOND',
      material: 'DIAMOND',
      purity: 'VS-GH',
      weight: 0.25,
      weight_unit: 'CT',
      rate_source: 'DIAMOND',
      labour_type: 'FIXED',
      metadata: { label: 'DIAMOND', less: false, n: 2 },
    });
  });
});

describe('itemProblems', () => {
  it('names what is missing', () => {
    assert.deepEqual(itemProblems(item()), []);
    assert.deepEqual(itemProblems(item({ purity: ' ' })), ['Purity is missing']);
    assert.deepEqual(itemProblems(item({ gross: '' })), ['Gross weight is missing']);
    assert.deepEqual(itemProblems(item({ gross: '0.5', subItems: [sub({ name: 'SPRING', weight: '0.5' })] })), ['Sub-items weigh as much as the gross weight or more']);
    assert.deepEqual(itemProblems(item({ labour_type: 'FIXED' })), ['Enter the Fixed labour in rupees']);
    assert.deepEqual(itemProblems(item({ labour_type: 'PER_GRAM', labour_per_gram: '0' })), ['Enter the labour in rupees per gram']);
    assert.deepEqual(itemProblems(item({ subItems: [sub({ type: 'DIAMOND' }), sub({ weight: '0.1' })] })), [
      'Sub-item 1: enter the diamond weight in carat',
      'Sub-item 2: enter the name',
    ]);
  });

  it('names a value that is not a number', () => {
    assert.deepEqual(itemProblems(item({ gross: 'five' })), ['Gross Wt must be a number']);
    assert.deepEqual(itemProblems(item({ labour_percent: '-2' })), ['Labour must be a number']);
    assert.deepEqual(itemProblems(item({ subItems: [sub({ name: 'SPRING', weight: '0.1', amount: 'abc' })] })), ['Sub-item 1: Amount must be a number']);
  });
});

describe('sameItem', () => {
  it('ignores keys and how a number is written', () => {
    assert.equal(sameItem(item({ gross: '5.5', subItems: [sub({ name: 'SPRING', weight: '0.7' })] }), item({ gross: '5.50', subItems: [sub({ name: 'SPRING', weight: '.7' })] })), true);
  });

  it("sees a change in any priced detail, and '' versus '0' labour", () => {
    assert.equal(sameItem(item(), item({ labour_percent: '0' })), false);
    assert.equal(sameItem(item(), item({ purity: '18K' })), false);
    assert.equal(sameItem(item({ subItems: [sub({ name: 'SPRING' })] }), item({ subItems: [sub({ name: 'SPRING', less: false })] })), false);
    assert.equal(sameItem(item({ labour_percent: '12' }), item({ labour_percent: '12', labour_fixed: '900' })), true, 'only the chosen labour type counts');
  });
});

describe('itemFromSaved', () => {
  it('opens a product of Add Multiple Products exactly as it was typed', () => {
    const typed = item({ labour_percent: '12', subItems: [sub({ name: 'SPRING', weight: '0.7', amount: '5000' }), sub({ type: 'DIAMOND', weight: '0.25', quality: 'VS-GH', less: false })] });
    const { item: opened, unfit } = itemFromSaved({ gross_weight: 5.5, net_weight: 4.8, components: itemComponents(typed) });
    assert.equal(unfit, null);
    assert.equal(sameItem(opened, typed), true);
  });

  it('turns a making line into the matching labour type', () => {
    const making = (extra: Partial<SavedComponent>): SavedComponent => ({ component_type: 'MAKING', material: 'GOLD', purity: '22K', weight: 4.8, percentage_charge: 0, fixed_charge: 0, ...extra });
    const open = (m: SavedComponent) => itemFromSaved({ gross_weight: 4.8, net_weight: 4.8, components: [metal(), m] }).item;
    assert.deepEqual([open(making({ percentage_charge: 14 })).labour_type, open(making({ percentage_charge: 14 })).labour_percent], ['PERCENT', '14']);
    assert.deepEqual([open(making({ fixed_charge: 1500 })).labour_type, open(making({ fixed_charge: 1500 })).labour_fixed], ['FIXED', '1500']);
    assert.deepEqual([open(making({ per_gram_charge: 450 })).labour_type, open(making({ per_gram_charge: 450 })).labour_per_gram], ['PER_GRAM', '450']);
    assert.deepEqual([open(making({})).labour_type, open(making({})).labour_percent], ['PERCENT', '0']);
  });

  it('names stone and other charges that have no name', () => {
    const { item: opened } = itemFromSaved({ gross_weight: 4.8, net_weight: 4.8, components: [metal(), { component_type: 'STONE', fixed_charge: 3000 }, { component_type: 'OTHER', fixed_charge: 200 }] });
    assert.deepEqual(opened.subItems.map((s) => [s.type, s.name, s.amount, s.weight, s.less]), [
      ['STONE', 'STONE', '3000', '', false],
      ['OTHER', 'OTHER', '200', '', false],
    ]);
  });

  it('shows less weight that no sub-item explains as LESS WT, so the net weight stays', () => {
    const { item: opened, unfit } = itemFromSaved({ gross_weight: 5.5, net_weight: 4.8, components: [metal()] });
    assert.equal(unfit, null);
    assert.deepEqual(opened.subItems.map((s) => [s.type, s.name, s.weight, s.less, s.amount]), [['OTHER', LESS_WT, '0.7', true, '']]);
    assert.equal(netWeight(opened), 4.8);
  });

  it('counts a weighed stone without a saved Less from net when the weights say so', () => {
    const { item: opened } = itemFromSaved({ gross_weight: 5.1, net_weight: 4.8, components: [metal(), { component_type: 'STONE', weight: 0.3, weight_unit: 'GM', fixed_charge: 900 }] });
    assert.deepEqual(opened.subItems.map((s) => [s.name, s.less]), [['STONE', true]]);
    assert.equal(netWeight(opened), 4.8);
  });

  it('keeps the order in which the sub-items were typed', () => {
    const line = (label: string, n: number): SavedComponent => ({ component_type: 'OTHER', fixed_charge: 1, metadata: { label, less: false, n } });
    const { item: opened } = itemFromSaved({ gross_weight: 4.8, net_weight: 4.8, components: [line('B', 2), metal(), line('A', 1)] });
    assert.deepEqual(opened.subItems.map((s) => s.name), ['A', 'B']);
  });

  it('uses the known metal and purity of a product without price details', () => {
    const { item: opened, unfit } = itemFromSaved({ gross_weight: 10, net_weight: 9.5, components: [] }, { material: 'SILVER', purity: '92.5' });
    assert.deepEqual([opened.material, opened.purity, opened.gross, unfit], ['SILVER', '92.5', '10', null]);
    assert.equal(netWeight(opened), 9.5);
  });

  it('uses the known weights of a product without price details', () => {
    const { item: opened, unfit } = itemFromSaved({ components: [] }, { material: 'GOLD', purity: '22K', gross: 5.5, net: 4.8 });
    assert.deepEqual([opened.gross, opened.subItems.map((s) => [s.name, s.weight]), unfit], ['5.5', [[LESS_WT, '0.7']], null]);
  });

  it('leaves out a known gross weight below the net weight, and never locks a product without price details', () => {
    const { item: opened, unfit } = itemFromSaved({ components: [] }, { gross: 12, net: 12.5 });
    assert.deepEqual([opened.gross, opened.subItems, unfit], ['12.5', [], null]);
    assert.equal(itemFromSaved({ gross_weight: 12, net_weight: 12.5, components: [] }).unfit, null);
  });

  it('takes the price weight of a priced product from its metal line, not from what is known elsewhere', () => {
    const { item: opened } = itemFromSaved({ components: [metal()] }, { gross: 5.5, net: 9 });
    assert.deepEqual([opened.gross, netWeight(opened)], ['5.5', 4.8]);
  });

  it('says why price details do not fit the table', () => {
    const unfit = (components: SavedComponent[], gross = 4.8) => itemFromSaved({ gross_weight: gross, net_weight: 4.8, components }).unfit;
    assert.match(unfit([metal(), metal({ material: 'SILVER', purity: '92.5' })]) ?? '', /2 metal lines/);
    assert.match(unfit([metal({ labour_type: 'PERCENT', percentage_charge: 10 }), { component_type: 'MAKING', fixed_charge: 500 }]) ?? '', /labour/);
    assert.match(unfit([metal(), { component_type: 'STONE', fixed_charge: 900, labour_type: 'PERCENT', percentage_charge: 5 }]) ?? '', /%/);
    assert.match(unfit([metal()], 4.5) ?? '', /net weight/);
    assert.match(unfit([{ component_type: 'STONE', fixed_charge: 900 }]) ?? '', /no metal line/);
  });
});

describe('tagDetailsOf', () => {
  it('reads the ERP columns and writes dates as YYYY-MM-DD', () => {
    assert.deepEqual(tagDetailsOf({ HUID: 'Q717JL', Item: 'BANGLES', Size: 0, 'Cntr Name': 'DBG-1', 'Tag Gen. Date': '15/11/2025' }), {
      ...BLANK_TAGS,
      huid: 'Q717JL',
      item: 'BANGLES',
      size: '0',
      counter: 'DBG-1',
      tag_date: '2025-11-15',
    });
    assert.equal(tagDetailsOf({ 'Tag Gen. Date': 45976 }).tag_date, '2025-11-15');
    assert.equal(tagDetailsOf({ 'Tag Gen. Date': '2026-01-02' }).tag_date, '2026-01-02');
    assert.equal(tagDetailsOf({ 'Tag Gen. Date': 'next week' }).tag_date, 'next week');
  });

  it('reads the voucher, center and amounts of the tag', () => {
    const tags = tagDetailsOf({
      'Vch No': 1204, 'Vch Date': '05-04-2026', 'Center Name': 'MAIN', Pcs: 2, 'Oth Gold Wt': '0.450', 'Di. Pcs': '14', 'Di. Amt': '₹ 45,500.50', 'Cost MRP': '1,25,000', MRP: 150000,
    });
    assert.deepEqual(
      [tags.vch_no, tags.vch_date, tags.center, tags.pcs, tags.oth_gold_wt, tags.di_pcs, tags.di_amt, tags.cost_mrp, tags.mrp],
      ['1204', '2026-04-05', 'MAIN', '2', '0.45', '14', '45500.5', '125000', '150000'],
    );
  });

  it('shows Labour Rate and Di. Wt of the first ERP import until one is typed, also when that one is empty', () => {
    const erp = { 'Labour Rate': 850, 'Di. Wt': '3.99' };
    const of = (meta: object) => [tagDetailsOf(meta).labour_rate, tagDetailsOf(meta).di_wt];
    assert.deepEqual(of(erp), ['850', '3.99']);
    assert.deepEqual(of({ ...erp, 'Tag Labour Rate': '900', 'Tag Di. Wt': '4.1' }), ['900', '4.1']);
    assert.deepEqual(of({ ...erp, 'Tag Labour Rate': '', 'Tag Di. Wt': '' }), ['', '']);
  });

  it('shows Excel errors and words in a number column as empty', () => {
    const tags = tagDetailsOf({ 'Vch No': '#N/A', 'Vch Date': '#N/A', 'Center Name': '#REF!', Pcs: '#N/A', MRP: 'abc', 'Cost MRP': -5 });
    assert.deepEqual([tags.vch_no, tags.vch_date, tags.center, tags.pcs, tags.mrp, tags.cost_mrp], ['', '', '', '', '', '']);
  });
});

describe('tag details: checks and totals', () => {
  it('number columns must hold a number of 0 or more', () => {
    assert.deepEqual(tagProblems({ ...BLANK_TAGS, pcs: '2', mrp: '0', vch_no: 'AB/12' }), []);
    assert.deepEqual(tagProblems({ ...BLANK_TAGS, pcs: 'two', di_wt: '-1', cost_mrp: '12a' }), ['Pcs must be a number', 'Di. Wt must be a number', 'Cost MRP must be a number']);
  });

  it('adds up the stones and other parts, LESS WT included, and the diamonds in carat', () => {
    const part = (extra: Partial<SubItem>): SubItem => ({ ...blankSubItem(), ...extra });
    const subItems = [
      part({ type: 'STONE', weight: '0.7', amount: '5000' }),
      part({ type: 'OTHER', name: LESS_WT, weight: '0.3' }),
      part({ type: 'OTHER', weight: '', amount: '250.5', less: false }),
    ];
    assert.deepEqual(subItemTotals({ subItems }), { di_wt: 0, oth_item_wt: 1, oth_item_amt: 5250.5 });
    assert.equal(hasDiamond({ subItems }), false);
    const withDiamonds = [...subItems, part({ type: 'DIAMOND', weight: '0.55' }), part({ type: 'DIAMOND', weight: '0.2' })];
    assert.deepEqual(subItemTotals({ subItems: withDiamonds }), { di_wt: 0.75, oth_item_wt: 1, oth_item_amt: 5250.5 });
    assert.equal(hasDiamond({ subItems: withDiamonds }), true);
  });
});

describe('Fixed price', () => {
  const fixed = (extra: Partial<ItemPart> = {}) => item({ material: 'SILVER', purity: 'FIXED', gross: '25', labour_percent: '12', fixed_price: '1030', ...extra });

  it('a Fixed row is one metal line with the price, no labour', () => {
    assert.deepEqual(itemComponents(fixed()), [
      { component_type: 'METAL', material: 'SILVER', purity: 'FIXED', weight: 25, weight_unit: 'GM', rate_source: 'SILVER_FIXED', fixed_charge: 1030 },
    ]);
  });

  it('a Fixed row needs a price, not a weight', () => {
    assert.deepEqual(itemProblems(fixed({ gross: '' })), []);
    assert.deepEqual(itemProblems(fixed({ fixed_price: '' })), ['Enter the price including GST']);
    assert.deepEqual(itemProblems(fixed({ fixed_price: '0' })), ['Enter the price including GST']);
    assert.deepEqual(itemProblems(fixed({ fixed_price: 'abc' })), ['Price including GST must be a number']);
    assert.ok(itemProblems(fixed({ gross: 'x' })).includes('Gross Wt must be a number'));
  });

  it('a saved Fixed product reads back the same', () => {
    const row = fixed();
    const { item: read, unfit } = itemFromSaved({ components: itemComponents(row), gross_weight: 25 });
    assert.equal(read.purity, 'FIXED');
    assert.equal(read.fixed_price, '1030');
    assert.equal(unfit, null);
    assert.ok(sameItem(row, read));
  });

  it('sameItem compares the fixed price, not the labour', () => {
    assert.ok(sameItem(fixed(), fixed({ labour_percent: '5' })));
    assert.ok(!sameItem(fixed(), fixed({ fixed_price: '1050' })));
  });
});

describe('the two copies', () => {
  const server = new URL('../../saraappbackend/src/products/item-row.ts', import.meta.url);
  it('the CMS and server copies are identical', { skip: !existsSync(server) && 'the server folder is not next to the CMS' }, () => {
    assert.equal(readFileSync(server, 'utf8'), readFileSync(new URL('../src/utils/itemRow.ts', import.meta.url), 'utf8'));
  });
});
