import { FIXED_PURITY } from '../pricing-engine/fixed-price.util';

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
  return dt.toISOString().slice(0, 19).replace('T', ' ');
}

/** Silver is named on the bill ("Silver Bar", "Silver Ornaments"); other purities print as stored. */
const SILVER_BILL_LABELS: Record<string, string> = {
  '999': 'Silver Bar',
  '92.5': 'Silver Ornaments',
  '925': 'Silver Ornaments',
};

function billPurity(purity: string | null | undefined, material?: string | null): string {
  const value = (purity || '22K').trim();
  if (value.toUpperCase() === FIXED_PURITY) return '-';
  return (material || '').trim().toUpperCase() === 'SILVER' ? (SILVER_BILL_LABELS[value] ?? value) : value;
}

export interface InvoicePdfInput {
  invoiceNumber: string;
  purchasedAt: Date | string;
  status: string;
  printCount: number;
  branchName: string;
  branchCode: string;
  counterName?: string | null;
  customerName: string;
  customerPhone: string;
  customerAddress?: string | null;
  customerPanNumber?: string | null;
  customerGstNumber?: string | null;
  salesExecutiveName?: string | null;
  cashierName?: string | null;
  subtotal: number;
  makingChargesTotal: number;
  stoneChargesTotal: number;
  discountAmount: number;
  gstAmount: number;
  roundingAmount: number;
  schemeRedeemedAmount: number;
  totalAmount: number;
  amountPaid: number;
  balanceDue: number;
  totalGoldWeightGm: number;
  items: Array<{
    itemName: string;
    barcode?: string | null;
    material?: string | null;
    purity: string;
    grossWeightGm: number;
    netWeightGm: number;
    ratePerGm: number;
    /** Sold at a set price: no rate or making is printed */
    isFixedPrice?: boolean;
    makingCharge: number;
    stoneCharge: number;
    discountAmount: number;
    gstRate: number;
    gstAmount: number;
    lineTotal: number;
  }>;
  payments: Array<{
    receiptNumber: string;
    paymentMode: string;
    amount: number;
    transactionReference?: string | null;
    paidAt: Date | string;
  }>;
}

/**
 * Generates a valid PDF 1.4 invoice buffer without external native dependencies.
 */
export function buildJewelleryInvoicePdf(data: InvoicePdfInput): Buffer {
  const lines: Array<{ text: string; bold?: boolean; size?: number }> = [];
  const copyLabel = data.printCount > 1 ? `REPRINT #${data.printCount}` : 'ORIGINAL CUSTOMER COPY';

  lines.push({ text: 'SARA GANDEVIKAR JEWELLERS PVT. LTD.', bold: true, size: 14 });
  lines.push({ text: `TAX INVOICE  |  ${copyLabel}`, bold: true, size: 11 });
  lines.push({ text: `Branch: ${data.branchName} (${data.branchCode})${data.counterName ? `  |  Counter: ${data.counterName}` : ''}`, size: 9 });
  lines.push({ text: '-----------------------------------------------------------------------------------------', size: 8 });
  lines.push({ text: `Invoice No: ${data.invoiceNumber}   |   Date: ${formatDate(data.purchasedAt)}   |   Status: ${data.status}`, bold: true, size: 9 });
  lines.push({ text: `Customer: ${data.customerName} (${data.customerPhone})`, size: 9 });
  if (data.customerAddress) {
    lines.push({ text: `Address: ${data.customerAddress}`, size: 8 });
  }
  if (data.customerGstNumber || data.customerPanNumber) {
    const taxParts: string[] = [];
    if (data.customerGstNumber) taxParts.push(`Customer GSTIN: ${data.customerGstNumber} (GST Benefit Eligible)`);
    if (data.customerPanNumber) taxParts.push(`PAN: ${data.customerPanNumber}`);
    lines.push({ text: taxParts.join('   |   '), bold: Boolean(data.customerGstNumber), size: 8 });
  }
  lines.push({
    text: `Sales Exec: ${data.salesExecutiveName || '-'}   |   Cashier: ${data.cashierName || '-'}`,
    size: 9,
  });
  lines.push({ text: '-----------------------------------------------------------------------------------------', size: 8 });
  lines.push({ text: 'ITEMIZED JEWELLERY DETAILS', bold: true, size: 10 });
  lines.push({ text: 'Item                      Barcode         Purity           Net(g)   Rate/g    Making    GST      Total', bold: true, size: 8 });
  lines.push({ text: '-----------------------------------------------------------------------------------------', size: 8 });

  for (const it of data.items) {
    const name = it.itemName.slice(0, 24).padEnd(25);
    const bc = (it.barcode || '-').slice(0, 14).padEnd(15);
    const pur = billPurity(it.purity, it.material).slice(0, 16).padEnd(16);
    const wt = it.netWeightGm.toFixed(3).padEnd(8);
    const rt = (it.isFixedPrice ? 'Fixed' : String(Math.round(it.ratePerGm))).padEnd(9);
    const mk = (it.isFixedPrice ? '-' : String(Math.round(it.makingCharge))).padEnd(9);
    const gst = String(Math.round(it.gstAmount)).padEnd(8);
    const tot = `INR ${Math.round(it.lineTotal)}`;
    lines.push({ text: `${name} ${bc} ${pur} ${wt} ${rt} ${mk} ${gst} ${tot}`, size: 8 });
  }

  lines.push({ text: '-----------------------------------------------------------------------------------------', size: 8 });
  lines.push({ text: `Total Gold Weight: ${data.totalGoldWeightGm.toFixed(3)} gm`, size: 9 });
  lines.push({ text: `Metal Subtotal: INR ${Math.round(data.subtotal).toLocaleString('en-IN')}   |   Making: INR ${Math.round(data.makingChargesTotal).toLocaleString('en-IN')}   |   Stone: INR ${Math.round(data.stoneChargesTotal).toLocaleString('en-IN')}`, size: 9 });
  lines.push({ text: `Discount: INR ${Math.round(data.discountAmount).toLocaleString('en-IN')}   |   GST: INR ${Math.round(data.gstAmount).toLocaleString('en-IN')}   |   Rounding: INR ${data.roundingAmount.toFixed(2)}`, size: 9 });
  if (data.schemeRedeemedAmount > 0) {
    lines.push({ text: `Gold SIP Scheme Redeemed: INR ${Math.round(data.schemeRedeemedAmount).toLocaleString('en-IN')}`, size: 9 });
  }
  lines.push({
    text: `GRAND TOTAL: INR ${data.totalAmount.toLocaleString('en-IN')}   |   PAID: INR ${data.amountPaid.toLocaleString('en-IN')}   |   BALANCE DUE: INR ${data.balanceDue.toLocaleString('en-IN')}`,
    bold: true,
    size: 10,
  });

  if (data.payments.length > 0) {
    lines.push({ text: '', size: 8 });
    lines.push({ text: 'PAYMENT RECEIPTS', bold: true, size: 9 });
    for (const p of data.payments) {
      lines.push({
        text: `${p.receiptNumber}  |  ${p.paymentMode}  |  INR ${p.amount.toLocaleString('en-IN')}  |  Ref: ${p.transactionReference || '-'}  |  ${formatDate(p.paidAt)}`,
        size: 8,
      });
    }
  }

  lines.push({ text: '', size: 8 });
  lines.push({ text: 'Thank you for choosing SARA Gandevikar Jewellers.', size: 9 });

  const linesPerPage = 48;
  const pages: Array<Array<{ text: string; bold?: boolean; size?: number }>> = [];
  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([]);

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  const pageObjNums: number[] = [];
  const nextObjStart = 5;
  for (let p = 0; p < pages.length; p++) {
    pageObjNums.push(nextObjStart + p * 2);
  }
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>\nendobj\n`,
  );
  objects.push('3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n');
  objects.push('4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >>\nendobj\n');

  for (let p = 0; p < pages.length; p++) {
    const pageObj = nextObjStart + p * 2;
    const contentObj = pageObj + 1;
    const streamCommands: string[] = ['BT'];
    let y = 760;
    for (const ln of pages[p]) {
      const font = ln.bold ? '/F2' : '/F1';
      const sz = ln.size || 9;
      streamCommands.push(`${font} ${sz} Tf`);
      streamCommands.push(`1 0 0 1 36 ${y} Tm`);
      streamCommands.push(`(${escapePdfText(ln.text)}) Tj`);
      y -= sz + 4;
    }
    streamCommands.push('ET');
    const stream = streamCommands.join('\n');

    objects.push(
      `${pageObj} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentObj} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObj} 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    );
  }

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}
