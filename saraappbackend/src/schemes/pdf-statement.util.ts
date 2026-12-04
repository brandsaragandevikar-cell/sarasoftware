/**
 * Generates a valid single- or multi-page PDF 1.4 statement buffer without external native dependencies.
 */
function escapePdfText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function formatDate(d: Date | string | null | undefined): string {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  // Business dates are in India time (servers run on UTC); en-CA gives YYYY-MM-DD
  return dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export interface StatementPdfPayload {
  scheme: {
    schemeNumber: string;
    status: string;
    monthlyInstallment: number;
    openingSource: string;
    branchName: string;
    createdAt: Date | string;
    startDate?: Date | string | null;
    maturityDate?: Date | string | null;
    bonusCreditedAmount?: number | null;
    bonusCreditedAt?: Date | string | null;
  };
  customer: {
    name: string;
    phone: string;
  };
  passbook: {
    totalInstallments: number;
    installmentsPaid: number;
    totalAmountPaid: number;
    totalGoldAccumulatedGm: number;
    additionalMaturityBenefit80PctINR: number;
    installments: Array<{
      installmentNumber: number;
      status: string;
      amount: number;
      paidAt?: Date | string | null;
      goldRatePer10Gm?: number | null;
      goldWeightGm: number;
      receiptNumber?: string | null;
      paymentMode?: string | null;
    }>;
    paymentAttempts?: Array<{
      installmentNumber: number;
      status: string;
      amount: number;
      gatewayOrderId: string;
      gatewayPaymentId?: string | null;
      failureReason?: string | null;
      createdAt: Date | string;
    }>;
  };
}

export function buildSchemeStatementPdf(data: StatementPdfPayload): Buffer {
  const lines: Array<{ text: string; bold?: boolean; size?: number }> = [];

  lines.push({ text: 'SARA GANDEVIKAR JEWELLERS PVT. LTD.', bold: true, size: 14 });
  lines.push({ text: 'Sara Suvarna Samruddhi - Gold SIP Complete Statement', bold: true, size: 11 });
  lines.push({ text: `Generated On: ${new Date().toISOString().slice(0, 19).replace('T', ' ')} UTC`, size: 9 });
  lines.push({ text: '--------------------------------------------------------------------------------', size: 9 });

  lines.push({ text: `Customer: ${data.customer.name} (${data.customer.phone})`, bold: true, size: 10 });
  lines.push({ text: `Scheme ID: ${data.scheme.schemeNumber}   |   Status: ${data.scheme.status}`, size: 10 });
  lines.push({ text: `Branch: ${data.scheme.branchName}   |   Channel: ${data.scheme.openingSource}`, size: 9 });
  lines.push({
    text: `Monthly Installment: INR ${data.scheme.monthlyInstallment.toLocaleString('en-IN')}   |   Duration: ${data.passbook.totalInstallments} Installments`,
    size: 9,
  });
  lines.push({
    text: `Start Date: ${formatDate(data.scheme.startDate)}   |   Maturity Date: ${formatDate(data.scheme.maturityDate)}`,
    size: 9,
  });
  lines.push({ text: '--------------------------------------------------------------------------------', size: 9 });

  lines.push({
    text: `Total Paid: INR ${data.passbook.totalAmountPaid.toLocaleString('en-IN')} (${data.passbook.installmentsPaid}/${data.passbook.totalInstallments})   |   Gold Accumulated: ${data.passbook.totalGoldAccumulatedGm.toFixed(3)} gm (22K)`,
    bold: true,
    size: 10,
  });
  const bonusStatus = data.scheme.bonusCreditedAt
    ? `CREDITED on ${formatDate(data.scheme.bonusCreditedAt)}`
    : data.scheme.status === 'CANCELLED'
      ? 'FORFEITED (Cancelled)'
      : 'ELIGIBLE ON COMPLETION (1st of month after maturity)';
  lines.push({
    text: `80% Showroom Benefit: INR ${data.passbook.additionalMaturityBenefit80PctINR.toLocaleString('en-IN')} (${bonusStatus})`,
    size: 9,
  });

  lines.push({ text: '', size: 8 });
  lines.push({ text: 'INSTALLMENT SCHEDULE (MONTH 1 TO MONTH 10)', bold: true, size: 10 });
  lines.push({ text: 'No.  Status    Amount      22K Rate/10g   Weight(gm)   Paid Date    Mode       Receipt', bold: true, size: 8 });
  lines.push({ text: '---------------------------------------------------------------------------------------', size: 8 });

  for (const inst of data.passbook.installments) {
    const no = String(inst.installmentNumber).padEnd(4);
    const st = inst.status.padEnd(9);
    const amt = `INR ${inst.amount}`.padEnd(11);
    const rt = (inst.goldRatePer10Gm ? `INR ${Math.round(inst.goldRatePer10Gm)}` : '-').padEnd(14);
    const wt = inst.goldWeightGm.toFixed(3).padEnd(12);
    const dt = formatDate(inst.paidAt).padEnd(12);
    const md = String(inst.paymentMode || '-').padEnd(10);
    const rc = inst.receiptNumber || '-';
    lines.push({ text: `${no} ${st} ${amt} ${rt} ${wt} ${dt} ${md} ${rc}`, size: 8 });
  }

  if (data.passbook.paymentAttempts && data.passbook.paymentAttempts.length > 0) {
    lines.push({ text: '', size: 8 });
    lines.push({ text: 'GATEWAY PAYMENT ATTEMPTS LOG', bold: true, size: 10 });
    for (const att of data.passbook.paymentAttempts) {
      lines.push({
        text: `#${att.installmentNumber} | ${att.status} | INR ${att.amount} | Order: ${att.gatewayOrderId} | Txn: ${att.gatewayPaymentId || '-'} | ${formatDate(att.createdAt)} ${att.failureReason ? `(${att.failureReason})` : ''}`,
        size: 8,
      });
    }
  }

  lines.push({ text: '', size: 8 });
  lines.push({ text: '* Verified backend statement generated from Sara Jewellers ledger.', size: 8 });

  return renderTextPdf(lines);
}

export type PdfLine = { text: string; bold?: boolean; size?: number };

/** Render simple text lines into a paginated A4 PDF (Helvetica / Helvetica-Bold). */
export function renderTextPdf(lines: PdfLine[]): Buffer {
  // Paginate lines (max ~48 lines per A4 page)
  const linesPerPage = 48;
  const pages: Array<typeof lines> = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }

  // Build PDF objects:
  // 1 = Catalog, 2 = Pages, 3 = F1 Helvetica, 4 = F2 Helvetica-Bold, then pairs of (Page, Content)
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  let nextObjId = 5;
  for (const pageLines of pages) {
    const pageObjId = nextObjId++;
    const contentObjId = nextObjId++;
    pageObjIds.push(pageObjId);

    const streamOps: string[] = ['BT'];
    let y = 800;
    for (const line of pageLines) {
      const font = line.bold ? 'F2' : 'F1';
      const size = line.size || 9;
      streamOps.push(`/${font} ${size} Tf`);
      streamOps.push(`1 0 0 1 36 ${y} Tm`);
      streamOps.push(`(${escapePdfText(line.text)}) Tj`);
      y -= size + 5;
    }
    streamOps.push('ET');
    const streamStr = streamOps.join('\n');

    objects[pageObjId] =
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`;
    objects[contentObjId] =
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(streamStr, 'utf8')} >>\nstream\n${streamStr}\nendstream\nendobj\n`;
  }

  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`;
  objects[3] = `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;
  objects[4] = `4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let i = 1; i < nextObjId; i++) {
    offsets[i] = Buffer.byteLength(pdf, 'utf8');
    pdf += objects[i];
  }

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${nextObjId}\n`;
  pdf += `0000000000 65535 f \n`;
  for (let i = 1; i < nextObjId; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${nextObjId} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

export interface ReceiptPdfPayload {
  receiptNumber: string;
  paidAt: Date | string;
  schemeNumber: string;
  schemeName: string;
  installmentNumber: number;
  totalInstallments: number;
  amount: number;
  goldRatePer10Gm: number;
  goldWeightCreditedGm: number;
  totalGoldAccumulatedGm: number;
  paymentMode: string;
  transactionReference?: string | null;
  branchName: string;
  customerName: string;
  customerPhone: string;
  receivedBy?: string | null;
}

/** Single-installment payment receipt for Sara Suvarna Samruddhi. */
export function buildSchemeReceiptPdf(data: ReceiptPdfPayload): Buffer {
  const rule = '--------------------------------------------------------------------------------';
  const inr = (n: number) => `INR ${Math.round(n).toLocaleString('en-IN')}`;
  const lines: PdfLine[] = [
    { text: 'SARA GANDEVIKAR JEWELLERS PVT. LTD.', bold: true, size: 14 },
    { text: `${data.schemeName} - Installment Payment Receipt`, bold: true, size: 11 },
    { text: rule, size: 9 },
    { text: `Receipt No: ${data.receiptNumber}`, bold: true, size: 11 },
    { text: `Payment Date: ${formatDate(data.paidAt)}`, size: 10 },
    { text: `Branch: ${data.branchName}`, size: 10 },
    { text: rule, size: 9 },
    { text: `Customer: ${data.customerName}`, size: 10 },
    { text: `Mobile: ${data.customerPhone}`, size: 10 },
    { text: `Scheme No: ${data.schemeNumber}`, size: 10 },
    { text: rule, size: 9 },
    { text: `Installment: ${data.installmentNumber} of ${data.totalInstallments}`, bold: true, size: 11 },
    { text: `Amount Paid: ${inr(data.amount)}`, bold: true, size: 11 },
    { text: `Payment Mode: ${data.paymentMode}${data.transactionReference ? `   |   Ref: ${data.transactionReference}` : ''}`, size: 10 },
    { text: `22K Gold Rate: ${inr(data.goldRatePer10Gm)} / 10 gm`, size: 10 },
    { text: `Gold Credited (this installment): ${data.goldWeightCreditedGm.toFixed(3)} gm`, size: 10 },
    { text: `Total Gold Accumulated: ${data.totalGoldAccumulatedGm.toFixed(3)} gm`, size: 10 },
    { text: rule, size: 9 },
  ];
  if (data.receivedBy) lines.push({ text: `Received By: ${data.receivedBy}`, size: 9 });
  lines.push({ text: '* Computer-generated receipt from the Sara Jewellers ledger. No signature required.', size: 8 });
  return renderTextPdf(lines);
}
