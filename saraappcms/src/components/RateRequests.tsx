import { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { useAuthStore } from '../store/authStore';
import { apiRequest } from '../utils/api';
import { showDateTime } from '../utils/date';
import { askConfirm, askText } from '../store/askStore';
import { notify } from '../utils/notify';

interface RateBatch {
  batch_id: string;
  status: 'PENDING' | 'SCHEDULED' | 'APPLIED' | 'REJECTED';
  effective_from: string;
  created_at: string;
  reason: string | null;
  decision_note: string | null;
  requested_by: { id: string; name: string };
  decided_by: { id: string; name: string } | null;
  changes: Array<{ label: string; unit: string; old_rate: number; new_rate: number; current_rate: number }>;
}

const LABELS = { PENDING: 'Waiting for approval', SCHEDULED: 'Planned', APPLIED: 'Done', REJECTED: 'Rejected' };
const COLORS = {
  PENDING: 'bg-warning-500/15 text-warning-300',
  SCHEDULED: 'bg-info-500/15 text-info-300',
  APPLIED: 'bg-success-500/15 text-success-400',
  REJECTED: 'bg-fg/10 text-ink-300',
};
const percent = (from: number, to: number) => (from > 0 ? `${to >= from ? '+' : ''}${(((to - from) / from) * 100).toFixed(2)}%` : 'new');

/** Rate changes that wait for approval or their start time, and the latest decided ones. */
export function RateRequests({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const { token, user } = useAuthStore();
  const canApprove = getRolePermissionSpec(user?.role).canApprovePricing;
  const [batches, setBatches] = useState<RateBatch[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiRequest<any>('/admin/rates/versions', token);
      setBatches(res.data ?? res);
    } catch {
      setBatches([]);
    }
  }, [token]);

  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, [load, refreshKey]);

  const decide = async (batch: RateBatch, action: 'approve' | 'reject') => {
    if (!token) return;
    const list = batch.changes.map((c) => `${c.label}: ₹${c.current_rate.toLocaleString('en-IN')} → ₹${c.new_rate.toLocaleString('en-IN')}`).join('\n');
    if (action === 'approve' && !(await askConfirm({ title: 'Approve these rates?', text: list, yes: 'Approve' }))) return;
    const note = action === 'reject' ? await askText({ title: 'Reject these rates?', text: list, label: 'Reason (optional):', yes: 'Reject' }) : '';
    if (note === null) return;
    setBusy(true);
    try {
      await apiRequest(`/admin/rates/versions/${batch.batch_id}/${action}`, token, { method: 'POST', body: JSON.stringify({ note: note || undefined }) });
      onChanged();
      await load();
    } catch (err) {
      notify.error(err, 'The request failed');
    } finally {
      setBusy(false);
    }
  };

  const open = batches.filter((b) => b.status === 'PENDING' || b.status === 'SCHEDULED');
  const shown = showAll ? batches : open;
  if (batches.length === 0) return null;

  return (
    <section className="mb-6 bg-surface border border-fg/10 rounded-xl p-5">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[16px] font-semibold text-heading">
          {showAll ? 'All rate changes' : `Waiting or planned rate changes (${open.length})`}
        </h3>
        <button type="button" onClick={() => setShowAll((v) => !v)} className="text-info-400 hover:text-info-300 text-[14px]">
          {showAll ? 'Show only waiting' : 'Show history'}
        </button>
      </div>
      {shown.length === 0 && <p className="text-ink-400 text-[14px]">Nothing is waiting.</p>}
      <ul className="divide-y divide-fg/5">
        {shown.map((b) => {
          const isOpen = b.status === 'PENDING' || b.status === 'SCHEDULED';
          const mine = b.requested_by.id === user?.id;
          return (
            <li key={b.batch_id} className="py-3 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1 text-[14px]">
                <p className="flex flex-wrap items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-xs font-medium ${COLORS[b.status]}`}>{LABELS[b.status]}</span>
                  <span className="text-ink-300">
                    {b.requested_by.name}, {showDateTime(b.created_at)}
                  </span>
                </p>
                {b.changes.map((c) => (
                  <p key={c.label} className="text-heading">
                    {c.label}: ₹{c.old_rate.toLocaleString('en-IN')} → <strong>₹{c.new_rate.toLocaleString('en-IN')}</strong>{' '}
                    <span className="text-ink-400">({percent(c.old_rate, c.new_rate)})</span>
                  </p>
                ))}
                {isOpen && new Date(b.effective_from) > new Date() && (
                  <p className="text-ink-300">Starts {showDateTime(b.effective_from)}</p>
                )}
                {b.reason && <p className="text-ink-400">Reason: {b.reason}</p>}
                {b.decided_by && (
                  <p className="text-ink-400">
                    {b.status === 'REJECTED' ? 'Rejected' : 'Approved'} by {b.decided_by.name}
                    {b.decision_note ? `: ${b.decision_note}` : ''}
                  </p>
                )}
                {!b.decided_by && b.decision_note && <p className="text-ink-400">{b.decision_note}</p>}
              </div>
              {isOpen && (
                <div className="flex gap-2">
                  {b.status === 'PENDING' && canApprove && !mine && (
                    <button type="button" disabled={busy} onClick={() => void decide(b, 'approve')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-success-600 hover:bg-success-700 text-on-color text-[14px] disabled:opacity-50">
                      <Check className="w-4 h-4" /> Approve
                    </button>
                  )}
                  {b.status === 'PENDING' && mine && <span className="text-ink-400 text-[13px] py-1.5">{canApprove ? 'Another Admin must approve' : 'An Admin must approve'}</span>}
                  {(canApprove || mine) && (
                    <button type="button" disabled={busy} onClick={() => void decide(b, 'reject')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-fg/10 hover:bg-fg/15 text-ink-200 text-[14px] disabled:opacity-50">
                      <X className="w-4 h-4" /> {mine ? 'Withdraw' : 'Reject'}
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
