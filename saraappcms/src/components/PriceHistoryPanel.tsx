import { useEffect, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { apiRequest } from '../utils/api';
import { partTitle } from './product-row/styles';
import { showDateTime } from '../utils/date';

interface PriceHistory {
  last_7_days: { low: number; high: number } | null;
  changes: Array<{ price: number | null; metal_rate: number | null; created_at: string }>;
}

const rupees = (value: number | null) => (value === null ? 'On request' : `₹${value.toLocaleString('en-IN')}`);

/**
 * Price changes of one product, with the lowest and highest price of the last 7 days: a part of the
 * Website & app section. Nothing is shown (not even `className`'s line) while there is no history.
 */
export function PriceHistoryPanel({ productId, className = '' }: { productId: string; className?: string }) {
  const { token } = useAuthStore();
  const [history, setHistory] = useState<PriceHistory | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    apiRequest<{ data?: PriceHistory } & PriceHistory>(`/pricing/products/${productId}/history`, token)
      .then((res) => active && setHistory(res.data ?? res))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token, productId]);

  if (!history || history.changes.length === 0) return null;
  return (
    <div className={className}>
      <h4 className={`${partTitle} mb-1`}>Price History</h4>
      {history.last_7_days && (
        <p className="text-sm text-ink-300 mb-4">
          Last 7 days: lowest <strong>{rupees(history.last_7_days.low)}</strong>, highest{' '}
          <strong>{rupees(history.last_7_days.high)}</strong>
        </p>
      )}
      <div className="max-h-64 overflow-y-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-ink-400">
            <tr>
              <th className="py-2 pr-4">Date</th>
              <th className="py-2 pr-4">Price</th>
              <th className="py-2">Metal rate per gram</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-fg/5 text-ink-200">
            {history.changes.map((c) => (
              <tr key={c.created_at + String(c.price)}>
                <td className="py-2 pr-4">{showDateTime(c.created_at)}</td>
                <td className="py-2 pr-4 font-semibold text-heading">{rupees(c.price)}</td>
                <td className="py-2">{c.metal_rate === null ? '-' : rupees(c.metal_rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
