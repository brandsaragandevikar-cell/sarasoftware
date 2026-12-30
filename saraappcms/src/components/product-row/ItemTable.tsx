import { useCallback, useEffect, type KeyboardEvent, type Ref } from 'react';
import { Copy, Trash2 } from 'lucide-react';
import { PurityInput } from '../PurityInput';
import { useAuthStore } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { purityForMaterial } from '../../utils/liveRates';
import { labourAtTodaysRate, lessWeight, netWeight, type BulkRow, type LabourType, type PreviewBody } from '../../utils/bulkProducts';
import { LABOUR_FIELD, isFixed } from '../../utils/itemRow';
import { amount, cell, head, headRight, inr } from './styles';

/** Price of one row from the same pricing engine as the website. */
export interface Preview {
  price: number;
  gst_rate: number;
  metal_rate: number | null;
  rate_missing?: string;
  making_source?: 'PRODUCT' | 'RULE' | 'DEFAULT' | 'NONE';
  /** A Fixed product: the price is the one typed, GST included */
  fixed_price?: boolean;
  price_breakup: { gold: number; diamond: number; making: number; stone: number; other: number; subtotal: number; discount: number; gst: number; total: number };
}

const LABOUR_TYPES: Array<{ value: LabourType; label: string; unit: string; help: string }> = [
  { value: 'PERCENT', label: '% of Amount', unit: '%', help: 'percent' },
  { value: 'FIXED', label: 'Fixed', unit: '₹', help: 'in rupees' },
  { value: 'PER_GRAM', label: 'Per gram', unit: '₹/g', help: 'in rupees per gram' },
];

/** Asks the pricing engine for the price of `body`, a moment after the typing stops. */
export function useRowPreview(body: PreviewBody | null, token: string | null, onPreview: (preview: Preview | null) => void) {
  const request = body ? JSON.stringify(body) : '';
  useEffect(() => {
    if (!request || !token) {
      onPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const json = await apiRequest<{ data?: Preview } & Preview>('/pricing/product-preview', token, { method: 'POST', body: request });
        if (!cancelled) onPreview(json.data ?? json);
      } catch {
        if (!cancelled) onPreview(null); // no old price next to new weights
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [request, token, onPreview]);
}

export interface RowActions {
  canCopy: boolean;
  onCopy: (key: string) => void;
  onRemove: (key: string) => void;
}

interface RowProps {
  row: BulkRow;
  index: number;
  selected: boolean;
  problems?: string[];
  preview?: Preview | null;
  body: PreviewBody | null;
  onSelect: (key: string) => void;
  onChange: (key: string, patch: Partial<BulkRow>) => void;
  onPreview: (key: string, preview: Preview | null) => void;
  actions?: RowActions;
}

function ItemRow({ row, index, selected, problems, preview, body, onSelect, onChange, onPreview, actions }: RowProps) {
  const { token } = useAuthStore();
  const { key } = row;
  const receive = useCallback((p: Preview | null) => onPreview(key, p), [key, onPreview]);
  useRowPreview(body, token, receive);

  const set = (patch: Partial<BulkRow>) => onChange(key, patch);
  const n = index + 1;
  const priced = preview && !preview.rate_missing ? preview : null;
  const b = priced?.price_breakup;
  const labour = LABOUR_TYPES.find((t) => t.value === row.labour_type) ?? LABOUR_TYPES[0];
  const labourField = LABOUR_FIELD[row.labour_type];
  // A Fixed row has a typed price including GST instead of rate and labour
  const fixed = isFixed(row);
  const none = <td className={`${amount} text-ink-400`}>–</td>;
  const text = (field: 'sku' | 'huid' | 'item' | 'sub_item' | 'size' | 'design_code', label: string) => (
    <td className="px-1 py-1">
      <input data-col={field} type="text" aria-label={`${label}, row ${n}`} value={row[field]} onChange={(e) => set({ [field]: e.target.value })} className={cell} />
    </td>
  );

  return (
    <>
      <tr
        data-row={index}
        onFocus={() => onSelect(key)}
        onClick={() => onSelect(key)}
        className={`border-t border-fg/5 ${problems ? 'bg-danger-500/10' : selected ? 'bg-info-500/10' : ''}`}
      >
        <td className="px-2 py-1 text-ink-400 text-right">{n}</td>
        {text('sku', 'Tag No')}
        {text('huid', 'HUID')}
        {text('item', 'Item')}
        {text('sub_item', 'Sub Item Name')}
        {text('size', 'Size')}
        {text('design_code', 'Design Code')}
        <td className="px-1 py-1">
          <select data-col="material" aria-label={`Metal, row ${n}`} value={row.material} onChange={(e) => set({ material: e.target.value, purity: purityForMaterial(e.target.value, row.purity) })} className={cell}>
            <option value="GOLD">Gold</option>
            <option value="SILVER">Silver</option>
            <option value="PLATINUM">Platinum</option>
          </select>
        </td>
        <td className="px-1 py-1">
          <PurityInput forProduct material={row.material} value={row.purity} onChange={(purity) => set({ purity })} className={cell} />
        </td>
        <td className="px-1 py-1">
          <input data-col="gross" type="number" step="0.001" min="0" aria-label={`Gross weight, row ${n}`} value={row.gross} onChange={(e) => set({ gross: e.target.value })} className={`${cell} text-right`} />
        </td>
        <td className={`${amount} text-ink-400`}>{lessWeight(row).toFixed(3)}</td>
        <td className={`${amount} text-heading`}>{Math.max(netWeight(row), 0).toFixed(3)}</td>
        {fixed ? none : <td className={amount}>{priced?.metal_rate ? inr(priced.metal_rate) : '–'}</td>}
        {fixed ? none : (
          <td className="px-1 py-1">
            <select
              data-col="labour_type"
              aria-label={`Labour rate type, row ${n}`}
              value={row.labour_type}
              onChange={(e) => {
                const labour_type = e.target.value as LabourType;
                const field = LABOUR_FIELD[labour_type];
                const start = labour_type !== 'PERCENT' && !row[field] ? labourAtTodaysRate(row, priced?.metal_rate, labour_type) : '';
                set({ labour_type, ...(start ? { [field]: start } : {}) });
              }}
              className={cell}
            >
              {LABOUR_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </td>
        )}
        {fixed ? none : (
          <td className="px-1 py-1">
            <input
              data-col="labour"
              type="number"
              step="0.01"
              min="0"
              placeholder={labour.unit}
              aria-label={`Labour ${labour.help}, row ${n}`}
              value={row[labourField]}
              onChange={(e) => set({ [labourField]: e.target.value })}
              className={`${cell} text-right`}
            />
          </td>
        )}
        {fixed ? none : (
          <td className={amount} title={priced && priced.making_source !== 'PRODUCT' ? 'No labour typed: taken from Pricing Rules or Settings' : undefined}>
            {b ? inr(b.making) : '–'}
            {b && b.making > 0 && priced?.making_source !== 'PRODUCT' && <span className="text-warning-400"> *</span>}
          </td>
        )}
        {fixed ? none : <td className={amount}>{b ? inr(b.stone + b.other + b.diamond) : '–'}</td>}
        <td className={`${amount} text-heading font-semibold`}>{b ? inr(b.subtotal - b.discount) : '–'}</td>
        <td className={amount}>{b ? inr(b.gst) : '–'}</td>
        {fixed ? (
          <td className="px-1 py-1">
            <input
              data-col="fixed_price"
              type="number"
              step="0.01"
              min="0"
              placeholder="₹ incl. GST"
              aria-label={`Price incl. GST, row ${n}`}
              value={row.fixed_price ?? ''}
              onChange={(e) => set({ fixed_price: e.target.value })}
              className={`${cell} !w-[130px] text-right font-bold placeholder:text-xs placeholder:font-normal`}
            />
          </td>
        ) : (
          <td className={`${amount} text-gold-400 font-bold`}>{priced ? inr(priced.price) : '–'}</td>
        )}
        {actions && (
          <td className="px-1 py-1 whitespace-nowrap">
            <button type="button" disabled={!actions.canCopy} onClick={(e) => { e.stopPropagation(); actions.onCopy(key); }} aria-label={`Copy row ${n}`} title="Copy row" className="p-1.5 text-ink-400 hover:text-heading rounded hover:bg-fg/5 disabled:opacity-40">
              <Copy className="w-4 h-4" />
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); actions.onRemove(key); }} aria-label={`Remove row ${n}`} title="Remove row" className="p-1.5 text-danger-400 rounded hover:bg-danger-500/20">
              <Trash2 className="w-4 h-4" />
            </button>
          </td>
        )}
      </tr>
      {(problems || preview?.rate_missing) && (
        <tr className={problems ? 'bg-danger-500/10' : ''}>
          <td />
          <td colSpan={actions ? 20 : 19} className={`px-2 pb-2 text-xs ${problems ? 'text-danger-400' : 'text-warning-400'}`}>
            {problems ? problems.join(' • ') : preview?.rate_missing}
          </td>
        </tr>
      )}
    </>
  );
}

/** The calculation of the chosen row, step by step. */
export function RowPrice({ row, index, preview }: { row: BulkRow; index: number; preview?: Preview | null }) {
  if (!preview || preview.rate_missing) return null;
  const b = preview.price_breakup;
  const labour =
    preview.making_source !== 'PRODUCT'
      ? ' (default)'
      : row.labour_type === 'FIXED'
        ? ' (Fixed)'
        : row.labour_type === 'PER_GRAM'
          ? ` (₹${row.labour_per_gram || 0} per g)`
          : ` (${row.labour_percent || 0}%)`;
  const steps: Array<[string, number]> = preview.fixed_price
    ? [['Total without GST', b.subtotal - b.discount], [`GST ${preview.gst_rate}%`, b.gst]]
    : [
        [`${row.material.charAt(0)}${row.material.slice(1).toLowerCase()} (${netWeight(row).toFixed(3)} g × ${inr(preview.metal_rate ?? 0)})`, b.gold],
        ...(b.diamond ? [['Diamond', b.diamond] as [string, number]] : []),
        [`Labour${labour}`, b.making],
        ['Other amount', b.stone + b.other],
        ...(b.discount ? [['Discount', -b.discount] as [string, number]] : []),
        ['Total without GST', b.subtotal - b.discount],
        [`GST ${preview.gst_rate}%`, b.gst],
      ];
  return (
    <dl aria-label={`Price of row ${index + 1}`} className="mt-4 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 bg-canvas border border-gold-500/25 rounded-xl px-5 py-3 text-sm">
      <div className="text-gold-400 font-bold">Row {index + 1}{row.sku && ` • ${row.sku}`}</div>
      {preview.fixed_price && <div className="text-ink-400">Fixed price, GST included</div>}
      {steps.map(([label, value]) => (
        <div key={label}>
          <dt className="text-xs text-ink-400">{label}</dt>
          <dd className="text-heading font-semibold tabular-nums">₹{inr(value)}</dd>
        </div>
      ))}
      <div className="text-right">
        <dt className="text-xs text-ink-400">Total with GST</dt>
        <dd className="text-gold-400 font-bold text-base tabular-nums">₹{inr(preview.price)}</dd>
      </div>
    </dl>
  );
}

interface TableProps {
  rows: BulkRow[];
  /** Rows that are not empty: only these are counted in the totals */
  filled: BulkRow[];
  previews: Record<string, Preview | null | undefined>;
  problems: Record<string, string[]>;
  selectedKey: string;
  /** What to price for a row; null = no price yet */
  bodyOf: (row: BulkRow) => PreviewBody | null;
  onSelect: (key: string) => void;
  onChange: (key: string, patch: Partial<BulkRow>) => void;
  onPreview: (key: string, preview: Preview | null) => void;
  /** Copy and remove buttons; without them the table has no action column */
  actions?: RowActions;
  tableRef?: Ref<HTMLTableElement>;
  onKeyDown?: (e: KeyboardEvent<HTMLTableElement>) => void;
}

/** The item table with its totals, the labour note and the price of the chosen row. */
export function ItemTable({ rows, filled, previews, problems, selectedKey, bodyOf, onSelect, onChange, onPreview, actions, tableRef, onKeyDown }: TableProps) {
  const priced = (row: BulkRow) => {
    const p = previews[row.key];
    return p && !p.rate_missing ? p : null;
  };
  const sum = (pick: (p: Preview) => number) => filled.reduce((t, r) => t + (priced(r) ? pick(priced(r)!) : 0), 0);
  const unpriced = filled.filter((r) => !priced(r)).length;
  const gstRates = [...new Set(filled.flatMap((r) => (previews[r.key] ? [previews[r.key]!.gst_rate] : [])))];
  const usesDefaultLabour = filled.some((r) => priced(r) && priced(r)!.making_source !== 'PRODUCT' && priced(r)!.price_breakup.making > 0);
  const selected = rows.find((r) => r.key === selectedKey) ?? rows[0];

  return (
    <>
      <div className="overflow-x-auto rounded-xl border border-fg/5">
        <table ref={tableRef} onKeyDown={onKeyDown} className="w-full min-w-[1870px] text-[13px] text-ink-300">
          <thead className="text-xs text-ink-400">
            <tr>
              <th className={headRight}>No.</th>
              <th className={`${head} w-[120px]`}>Tag No / SKU *</th>
              <th className={`${head} w-[95px]`}>HUID</th>
              <th className={`${head} w-[130px]`}>Item *</th>
              <th className={`${head} w-[120px]`}>Sub Item Name</th>
              <th className={`${head} w-[70px]`}>Size</th>
              <th className={`${head} w-[100px]`}>Design Code</th>
              <th className={`${head} w-[100px]`}>Metal</th>
              <th className={`${head} w-[95px]`}>Purity *</th>
              <th className={`${headRight} w-[90px]`}>Gross Wt *</th>
              <th className={headRight}>Less Wt</th>
              <th className={headRight}>Net Wt</th>
              <th className={headRight}>Rate / g</th>
              <th className={`${head} w-[125px]`}>Labour Rate Type</th>
              <th className={`${headRight} w-[95px]`}>Labour</th>
              <th className={headRight}>Labour Amt</th>
              <th className={headRight}>Other Amt</th>
              <th className={headRight}>Total (no GST)</th>
              <th className={headRight}>GST{gstRates.length === 1 ? ` ${gstRates[0]}%` : ''}</th>
              {/* No wider than the box for a fixed price: 130 and 2 x 4 pixels around it */}
              <th className={`${headRight} ${rows.some(isFixed) ? 'w-[138px]' : ''}`}>Total + GST</th>
              {actions && <th className={head} aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <ItemRow
                key={row.key}
                row={row}
                index={i}
                selected={row.key === selected.key}
                problems={problems[row.key]}
                preview={previews[row.key]}
                body={bodyOf(row)}
                onSelect={onSelect}
                onChange={onChange}
                onPreview={onPreview}
                actions={actions}
              />
            ))}
          </tbody>
          <tfoot className="border-t border-fg/10 text-heading font-semibold">
            <tr>
              <td colSpan={9} className="px-2 py-2">Total{unpriced > 0 && <span className="font-normal text-ink-400"> ({unpriced} without a price yet)</span>}</td>
              <td className={amount}>{filled.reduce((t, r) => t + (Number(r.gross) || 0), 0).toFixed(3)}</td>
              <td className={amount}>{filled.reduce((t, r) => t + lessWeight(r), 0).toFixed(3)}</td>
              <td className={amount}>{filled.reduce((t, r) => t + Math.max(netWeight(r), 0), 0).toFixed(3)}</td>
              <td colSpan={3} />
              <td className={amount}>{inr(sum((p) => p.price_breakup.making))}</td>
              <td className={amount}>{inr(sum((p) => p.price_breakup.stone + p.price_breakup.other + p.price_breakup.diamond))}</td>
              <td className={amount}>{inr(sum((p) => p.price_breakup.subtotal - p.price_breakup.discount))}</td>
              <td className={amount}>{inr(sum((p) => p.price_breakup.gst))}</td>
              <td className={`${amount} text-gold-400`}>{inr(sum((p) => p.price))}</td>
              {actions && <td />}
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-xs text-ink-500">
        % of Amount: labour changes when the Live Rate changes. Fixed: labour stays at the rupees typed here. Per gram: rupees for each gram of net weight.
        {onKeyDown && ' Press Enter to go to the next row.'}
        {usesDefaultLabour && <span className="text-warning-400"> * No labour typed, so it comes from Pricing Rules or Settings.</span>}
      </p>
      <RowPrice row={selected} index={rows.indexOf(selected)} preview={previews[selected.key]} />
    </>
  );
}
