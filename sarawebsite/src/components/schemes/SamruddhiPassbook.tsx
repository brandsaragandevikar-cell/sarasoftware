'use client';

import { useState } from 'react';
import { CheckCircle2, CreditCard, Download, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { buttonClasses } from '@/components/ui';
import { formatINR } from '@/config/schemes';
import { formatPaymentMode, goldSipApi, type Statement } from '@/lib/customer/goldSip';
import { formatDate, Row } from './SamruddhiShared';

const statusStyles: Record<string, string> = {
  PAID: 'bg-success/10 text-success',
  DUE: 'bg-primary/10 text-primary',
  GRACE: 'bg-warning/15 text-warning',
  OVERDUE: 'bg-error/10 text-error',
  UPCOMING: 'bg-muted text-ink-muted',
  CANCELLED: 'bg-muted text-ink-muted',
  PENDING: 'bg-muted text-ink-muted',
  CREDITED: 'bg-success/10 text-success',
  EXPECTED: 'bg-tint text-primary',
  FORFEITED: 'bg-muted text-ink-muted',
  SUCCESSFUL: 'bg-success/10 text-success',
  FAILED: 'bg-error/10 text-error',
  REFUNDED: 'bg-warning/15 text-warning',
  REVERSED: 'bg-muted text-ink-muted',
};

/** Passbook ledger, payment mode & transaction details, attempts log, and PDF downloads. */
export function Passbook({
  statement,
  paying,
  onPay,
  onError,
}: {
  statement: Statement;
  paying: boolean;
  onPay: (schemeId: string, installment: number) => void;
  onError: (err: unknown) => void;
}) {
  const { scheme, passbook } = statement;
  const upcoming = passbook.upcomingPayment;
  const benefit = passbook.maturityBenefit;
  const attempts = passbook.paymentAttempts ?? [];
  const [downloading, setDownloading] = useState('');

  const openLink = async (key: string, get: () => Promise<{ url: string }>) => {
    setDownloading(key);
    try {
      const { url } = await get();
      window.open(url, '_blank', 'noopener');
    } catch (err) {
      onError(err);
    } finally {
      setDownloading('');
    }
  };

  const metrics: [string, string][] = [
    ['Monthly Installment', formatINR(scheme.monthlyInstallment)],
    ['Installments Paid', `${passbook.installmentsPaid} / ${passbook.totalInstallments}`],
    ['Total Paid', formatINR(passbook.totalAmountPaid)],
    ['22K Gold Accumulated', `${passbook.totalGoldAccumulatedGm.toFixed(3)} gm`],
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-semibold text-primary">{scheme.schemeNumber}</span>
        <span className="rounded-full bg-tint px-3 py-1 text-xs font-medium">{scheme.status.replace(/_/g, ' ')}</span>
        {scheme.branch?.name && <span className="text-ink-muted">{scheme.branch.name}</span>}
      </div>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {metrics.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-line bg-tint/50 p-4">
            <dt className="text-xs text-ink-muted">{label}</dt>
            <dd className="mt-1 font-semibold text-ink">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="h-2 overflow-hidden rounded-full bg-muted" aria-label={`${passbook.progressPercent}% complete`}>
        <div className="h-full bg-gold-gradient" style={{ width: `${Math.min(100, passbook.progressPercent)}%` }} />
      </div>

      {passbook.isCancelled ? (
        <p className="rounded-md bg-muted p-4 text-sm text-ink-soft">This Gold SIP has been cancelled.</p>
      ) : upcoming ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-primary/30 bg-primary/5 p-5">
          <div>
            <p className="text-sm font-semibold text-primary">
              Installment {upcoming.installmentNumber} · {formatINR(upcoming.amount)}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {upcoming.opensAt && !upcoming.isDueNow ? `Opens on ${formatDate(upcoming.opensAt)}` : `Due by ${formatDate(upcoming.dueDate)}`}
              {upcoming.isLate ? ' · Late, you can still pay now' : ''}
            </p>
          </div>
          <button type="button" disabled={paying} onClick={() => onPay(scheme.id, upcoming.installmentNumber)} className={buttonClasses('primary')}>
            {paying ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
            Pay {formatINR(upcoming.amount)} Now
          </button>
        </div>
      ) : passbook.isCompleted ? (
        <p className="flex items-center gap-2 rounded-md bg-success/10 p-4 text-sm text-success">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> All {passbook.totalInstallments} installments completed. Maturity date:{' '}
          {formatDate(passbook.maturityDate)}.
        </p>
      ) : null}

      <div className="rounded-lg border border-gold/40 p-5">
        <h3 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Gold Accumulation & Benefits</h3>
        <dl className="mt-3 divide-y divide-line text-sm">
          <Row label="Current 22K Gold Rate (per 10 gm)" value={formatINR(passbook.currentGoldRatePer10Gm)} />
          <Row label="Current Value of Accumulated Gold" value={formatINR(passbook.currentGoldMarketValueINR)} />
          <Row label="80% Showroom-Paid Benefit" value={formatINR(passbook.additionalMaturityBenefit80PctINR)} highlight />
          <Row label="Total Estimated Scheme Value" value={formatINR(passbook.totalEstimatedMaturityValueINR)} strong />
        </dl>
      </div>

      <div>
        <h3 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Installment Schedule & Payment Details</h3>
        <div className="mt-3 overflow-x-auto rounded-lg border border-line">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-tint text-left text-xs text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">#</th>
                <th scope="col" className="px-3 py-2 font-medium">Status</th>
                <th scope="col" className="px-3 py-2 font-medium">Due / Paid</th>
                <th scope="col" className="px-3 py-2 font-medium">Amount</th>
                <th scope="col" className="px-3 py-2 font-medium">Payment Mode & Ref</th>
                <th scope="col" className="px-3 py-2 font-medium">22K Gold</th>
                <th scope="col" className="px-3 py-2 font-medium">Receipt</th>
              </tr>
            </thead>
            <tbody>
              {passbook.installments.map((i) => {
                const status = i.displayStatus ?? i.status;
                const modeLabel = formatPaymentMode(i.paymentMode);
                return (
                  <tr key={i.installmentNumber} className="border-t border-line">
                    <td className="px-3 py-2.5 font-semibold">{i.installmentNumber}</td>
                    <td className="px-3 py-2.5">
                      <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[status] ?? statusStyles.PENDING)}>{status}</span>
                    </td>
                    <td className="px-3 py-2.5">{formatDate(i.paidAt ?? i.dueDate)}</td>
                    <td className="px-3 py-2.5">{formatINR(i.amount)}</td>
                    <td className="px-3 py-2.5 text-xs">
                      {i.status === 'PAID' ? (
                        <div>
                          <span className="font-medium text-ink">{modeLabel}</span>
                          {i.transactionRef && <span className="block text-ink-muted">Ref: {i.transactionRef}</span>}
                          {!i.transactionRef && i.cashierName && <span className="block text-ink-muted">{i.cashierName}</span>}
                        </div>
                      ) : (
                        <span className="text-ink-muted">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">{i.goldWeightGm > 0 ? `${i.goldWeightGm.toFixed(3)} gm` : '—'}</td>
                    <td className="px-3 py-2.5">
                      {i.receiptNumber ? (
                        <button
                          type="button"
                          disabled={downloading === i.receiptNumber}
                          onClick={() => openLink(i.receiptNumber!, () => goldSipApi.receiptPdfLink(scheme.id, i.receiptNumber!))}
                          className="text-primary hover:underline disabled:opacity-50"
                        >
                          PDF
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                );
              })}
              {benefit && (
                <tr className="border-t border-line bg-tint/50">
                  <td className="px-3 py-2.5 font-semibold">{benefit.installmentNumber}</td>
                  <td className="px-3 py-2.5">
                    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', statusStyles[benefit.status] ?? statusStyles.EXPECTED)}>
                      {benefit.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">{formatDate(benefit.creditDate)}</td>
                  <td className="px-3 py-2.5 font-semibold text-success">+{formatINR(benefit.amount)}</td>
                  <td colSpan={3} className="px-3 py-2.5 text-xs font-medium text-success">
                    {benefit.percentage}% Showroom-Paid Maturity Benefit
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {attempts.length > 0 && (
        <div>
          <h3 className="font-body text-sm font-semibold uppercase tracking-wide text-primary">Recent Payment Attempts</h3>
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line text-sm">
            {attempts.slice(0, 6).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-ink">
                    Installment #{a.installmentNumber} · {formatINR(a.amount)} · {formatPaymentMode(a.paymentMode)}
                  </p>
                  <p className="text-xs text-ink-muted">
                    Order: {a.gatewayOrderId} · {formatDate(a.createdAt)}
                    {a.gatewayPaymentId ? ` · ID: ${a.gatewayPaymentId}` : ''}
                  </p>
                  {a.failureReason && <p className="mt-0.5 text-xs text-error">{a.failureReason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', statusStyles[a.status] ?? statusStyles.PENDING)}>
                    {a.status}
                  </span>
                  {a.status === 'FAILED' && upcoming && (
                    <button
                      type="button"
                      disabled={paying}
                      onClick={() => onPay(scheme.id, upcoming.installmentNumber)}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Retry
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button
        type="button"
        disabled={downloading === 'statement'}
        onClick={() => openLink('statement', () => goldSipApi.statementPdfLink(scheme.id))}
        className={buttonClasses('outline')}
      >
        {downloading === 'statement' ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
        Download Complete Statement (PDF)
      </button>
      <p className="text-xs text-ink-muted">To change the amount before the 1st payment or to discontinue a Gold SIP, please use the SARA app or call us.</p>
    </div>
  );
}
