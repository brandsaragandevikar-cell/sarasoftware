import { hasDiamond, isFixed, subItemTotals, type TagDetails } from '../../utils/itemRow';
import type { BulkRow } from '../../utils/bulkProducts';
import type { Preview } from './ItemTable';
import { inr, partTitle, tallCell } from './styles';

/** The ERP writes dates in many ways; only a real date gets the date box */
const isDay = (v: string) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v);

interface Props {
  row: BulkRow;
  preview?: Preview | null;
  onChange: (patch: Partial<TagDetails>) => void;
}

/**
 * Voucher, center, weights and amounts of the tag, in the order of the shop's Excel (System details). Only information:
 * nothing here changes the price. The calculated boxes follow the item table and the sub-items.
 */
export function TagDetailsPart({ row, preview, onChange }: Props) {
  const price = preview && !preview.rate_missing && !isFixed(row) ? preview.price_breakup : null;
  const totals = subItemTotals(row);
  const diamond = hasDiamond(row);

  const text = (key: keyof TagDetails, label: string) => (
    <label key={key}>
      <span className="block mb-1">{label}</span>
      <input type="text" maxLength={80} value={row[key]} onChange={(e) => onChange({ [key]: e.target.value })} className={tallCell} />
    </label>
  );
  const day = (key: 'tag_date' | 'vch_date', label: string) => (
    <label key={key}>
      <span className="block mb-1">{label}</span>
      <input type={isDay(row[key]) ? 'date' : 'text'} value={row[key]} onChange={(e) => onChange({ [key]: e.target.value })} className={tallCell} />
    </label>
  );
  const number = (key: keyof TagDetails, label: string, step = '0.01') => (
    <label key={key}>
      <span className="block mb-1">{label}</span>
      <input type="number" step={step} min="0" value={row[key]} onChange={(e) => onChange({ [key]: e.target.value })} className={`${tallCell} text-right`} />
    </label>
  );
  const calculated = (label: string, value: string, from: string) => (
    <label key={label} title={from}>
      <span className="block mb-1">{label} <span className="text-ink-500">(calculated)</span></span>
      <input type="text" readOnly value={value} className={`${tallCell} !bg-fg/5 !text-ink-400 text-right cursor-default`} />
    </label>
  );
  const rupees = (value: number | undefined) => (value === undefined ? '–' : inr(value));

  return (
    <div role="group" aria-label="Tag details">
      <h4 className={partTitle}>Tag details</h4>
      <p className="mt-0.5 mb-3 text-xs text-ink-500">Only for this CMS. Customers do not see it, and it does not change the price.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 min-[100rem]:grid-cols-6 gap-4 text-xs text-ink-400">
        {day('tag_date', 'Tag Gen. Date')}
        {text('vch_no', 'Vch No')}
        {day('vch_date', 'Vch Date')}
        {text('center', 'Center Name')}
        {number('pcs', 'Pcs', '1')}
        {number('labour_rate', 'Labour Rate')}
        {number('oth_gold_wt', 'Oth Gold Wt (g)', '0.001')}
        {number('di_pcs', 'Di. Pcs', '1')}
        {diamond ? calculated('Di. Amt', rupees(price?.diamond), 'The Diamond sub-items at the Live Rate') : number('di_amt', 'Di. Amt')}
        {diamond ? calculated('Di. Wt (ct)', totals.di_wt.toFixed(3), 'The weight of the Diamond sub-items') : number('di_wt', 'Di. Wt (ct)', '0.001')}
        {calculated('Oth. Item Wt (g)', totals.oth_item_wt.toFixed(3), 'The weight of the Stone and Other sub-items')}
        {number('cost_mrp', 'Cost MRP')}
        {number('mrp', 'MRP')}
        {calculated('Metal Amt', rupees(price?.gold), 'Net Wt x Rate / g')}
        {calculated('Oth. Item Amt', inr(totals.oth_item_amt), 'The amount of the Stone and Other sub-items')}
      </div>
    </div>
  );
}
