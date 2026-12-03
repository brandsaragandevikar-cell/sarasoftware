import { DocumentSeriesType, Prisma, RoundingMode } from '@prisma/client';

const DEFAULT_PREFIXES: Record<DocumentSeriesType, string> = {
  PURCHASE_INWARD: 'PINV',
  BARCODE_INWARD: 'BINW',
  BARCODE_OUTWARD: 'BOUT',
  COUNTER_INWARD: 'CINW',
  COUNTER_OUTWARD: 'COUT',
  SALES_INVOICE: 'INV',
  INVOICE_REVERSAL: 'REV',
};

/**
 * Computes Indian fiscal year label (Apr-Mar), e.g. 2026-27.
 */
export function getCurrentFiscalYearLabel(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = date.getMonth();
  const startYear = m >= 3 ? y : y - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
}

/**
 * Generates the next formatted document/voucher number inside a Prisma transaction
 * using DocumentSeries when configured, falling back to safe defaults.
 */
export async function nextDocumentNumber(
  tx: Prisma.TransactionClient,
  docType: DocumentSeriesType,
  options?: { branchId?: string | null; branchCode?: string | null; date?: Date },
): Promise<string> {
  const fiscalYear = getCurrentFiscalYearLabel(options?.date);
  const branchId = options?.branchId ?? null;
  const branchCode = options?.branchCode?.trim().toUpperCase();

  if (!(tx as any).documentSeries) {
    const fallbackPrefix =
      branchCode && docType === DocumentSeriesType.SALES_INVOICE
        ? `${DEFAULT_PREFIXES[docType]}-${branchCode}`
        : DEFAULT_PREFIXES[docType];
    return `${fallbackPrefix}-${fiscalYear}-${String(Date.now()).slice(-5)}`;
  }

  const existing =
    (branchId
      ? await tx.documentSeries.findFirst({
          where: { branch_id: branchId, doc_type: docType, fiscal_year: fiscalYear, status: 'ACTIVE' },
        })
      : null) ??
    (await tx.documentSeries.findFirst({
      where: { branch_id: null, doc_type: docType, fiscal_year: fiscalYear, status: 'ACTIVE' },
    }));

  if (existing) {
    const updated = await tx.documentSeries.update({
      where: { id: existing.id },
      data: { next_seq: { increment: 1 } },
    });
    const seq = updated.next_seq - 1;
    const prefix = branchCode && !existing.prefix.includes(branchCode) && docType === DocumentSeriesType.SALES_INVOICE
      ? `${existing.prefix}-${branchCode}`
      : existing.prefix;
    return `${prefix}-${fiscalYear}-${String(seq).padStart(existing.padding, '0')}`;
  }

  const created = await tx.documentSeries.create({
    data: {
      branch_id: branchId,
      doc_type: docType,
      prefix:
        branchCode && docType === DocumentSeriesType.SALES_INVOICE
          ? `${DEFAULT_PREFIXES[docType]}-${branchCode}`
          : DEFAULT_PREFIXES[docType],
      fiscal_year: fiscalYear,
      next_seq: 2,
      padding: 5,
    },
  });

  return `${created.prefix}-${fiscalYear}-${String(1).padStart(created.padding, '0')}`;
}

/**
 * Applies configured invoice rounding rule and returns { roundedTotal, roundingAmount }.
 */
export function applyInvoiceRounding(
  rawTotal: number,
  mode: RoundingMode = RoundingMode.NEAREST_RUPEE,
): { roundedTotal: number; roundingAmount: number } {
  let rounded = rawTotal;
  if (mode === RoundingMode.NEAREST_RUPEE) {
    rounded = Math.round(rawTotal);
  } else if (mode === RoundingMode.ROUND_UP) {
    rounded = Math.ceil(rawTotal);
  } else if (mode === RoundingMode.ROUND_DOWN) {
    rounded = Math.floor(rawTotal);
  } else {
    rounded = Number(rawTotal.toFixed(2));
  }
  return {
    roundedTotal: rounded,
    roundingAmount: Number((rounded - rawTotal).toFixed(2)),
  };
}
