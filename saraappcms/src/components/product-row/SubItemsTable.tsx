import { Trash2 } from 'lucide-react';
import { DIAMOND_QUALITIES } from '../../utils/liveRates';
import type { SubItem, SubItemType } from '../../utils/itemRow';
import { cell, head, headRight } from './styles';

/** Spring, stones, diamonds and other parts of one item. For a Fixed item only their weights count. */
export function SubItemsTable({ subItems, onChange, fixed = false }: { subItems: SubItem[]; onChange: (next: SubItem[]) => void; fixed?: boolean }) {
  const change = (sub: SubItem, patch: Partial<SubItem>) => onChange(subItems.map((s) => (s.key === sub.key ? { ...s, ...patch } : s)));
  return (
    <div className="overflow-x-auto rounded-xl border border-fg/5">
      <table className="w-full min-w-[820px] text-[13px] text-ink-300">
        <thead className="text-xs text-ink-400">
          <tr>
            <th className={headRight}>No.</th>
            <th className={`${head} w-[120px]`}>Type</th>
            <th className={head}>Item Name</th>
            <th className={`${head} w-[120px]`}>Diamond Quality</th>
            <th className={head}>Less from net</th>
            <th className={`${headRight} w-[130px]`}>Weight</th>
            <th className={`${headRight} w-[130px]`}>Amount ₹</th>
            <th className={`${headRight} w-[130px]`}>Labour ₹</th>
            <th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {subItems.map((s, i) => {
            const diamond = s.type === 'DIAMOND';
            const n = i + 1;
            return (
              <tr key={s.key} className="border-t border-fg/5">
                <td className="px-2 py-1 text-right text-ink-400">{n}</td>
                <td className="px-1 py-1">
                  <select aria-label={`Type, sub-item ${n}`} value={s.type} onChange={(e) => change(s, { type: e.target.value as SubItemType })} className={cell}>
                    <option value="STONE">Stone</option>
                    <option value="DIAMOND">Diamond</option>
                    <option value="OTHER">Other</option>
                  </select>
                </td>
                <td className="px-1 py-1"><input type="text" aria-label={`Name, sub-item ${n}`} placeholder="e.g. SPRING" value={s.name} onChange={(e) => change(s, { name: e.target.value })} className={cell} /></td>
                <td className="px-1 py-1">
                  <select aria-label={`Diamond quality, sub-item ${n}`} disabled={!diamond} value={s.quality} onChange={(e) => change(s, { quality: e.target.value })} className={cell}>
                    <option value="">{diamond ? 'Standard' : '–'}</option>
                    {[...new Set([...DIAMOND_QUALITIES, ...(s.quality ? [s.quality] : [])])].map((q) => <option key={q} value={q}>{q}</option>)}
                  </select>
                </td>
                <td className="px-2 py-1"><input type="checkbox" aria-label={`Less from net weight, sub-item ${n}`} checked={s.less} onChange={(e) => change(s, { less: e.target.checked })} className="w-4 h-4" /></td>
                <td className="px-1 py-1">
                  <div className="flex items-center gap-1">
                    <input type="number" step="0.001" min="0" aria-label={`Weight, sub-item ${n}`} value={s.weight} onChange={(e) => change(s, { weight: e.target.value })} className={`${cell} text-right`} />
                    <span className="text-xs text-ink-500 w-4">{diamond ? 'ct' : 'g'}</span>
                  </div>
                </td>
                <td className="px-1 py-1">
                  <input type="number" step="0.01" min="0" disabled={diamond || fixed} aria-label={`Amount, sub-item ${n}`} placeholder={diamond ? 'Live Rate' : ''} value={diamond ? '' : s.amount} onChange={(e) => change(s, { amount: e.target.value })} className={`${cell} text-right`} />
                </td>
                <td className="px-1 py-1"><input type="number" step="0.01" min="0" disabled={fixed} aria-label={`Labour, sub-item ${n}`} value={s.labour} onChange={(e) => change(s, { labour: e.target.value })} className={`${cell} text-right`} /></td>
                <td className="px-1 py-1 text-right">
                  <button type="button" onClick={() => onChange(subItems.filter((x) => x.key !== s.key))} aria-label={`Remove sub-item ${n}`} className="p-1.5 text-danger-400 rounded hover:bg-danger-500/20">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {subItems.length === 0 && <p className="text-center py-4 text-ink-500 text-sm">No sub-items. Add spring, stones or diamonds here if this item has them.</p>}
      {fixed && subItems.length > 0 && <p className="px-3 py-2 border-t border-fg/5 text-xs text-ink-500">Amount and Labour are not added: the fixed price is the whole price.</p>}
    </div>
  );
}
