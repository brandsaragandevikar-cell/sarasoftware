/**
 * Remove a test/duplicate customer and their Gold SIP schemes (with payments) from the database.
 *
 *   node scripts/dev/delete-customer.js 9150511540            -> DRY RUN: only shows what would be deleted
 *   node scripts/dev/delete-customer.js 9150511540 --confirm  -> permanently deletes it
 *
 * Uses DATABASE_URL (from the terminal, or saraappbackend/.env).
 * Refuses to delete a customer who has jewellery bills, bill payments or selling-counter records.
 */
const { PrismaClient } = require('@prisma/client');

const rawPhone = process.argv[2];
const confirm = process.argv.includes('--confirm');

function phoneVariants(raw) {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  let d10 = null;
  if (digits.length === 10) d10 = digits;
  else if (digits.length === 11 && digits.startsWith('0')) d10 = digits.slice(1);
  else if (digits.length === 12 && digits.startsWith('91')) d10 = digits.slice(2);
  if (!d10) return null;
  return [`+91${d10}`, d10, `91${d10}`, `0${d10}`, `+91 ${d10.slice(0, 5)} ${d10.slice(5)}`];
}

function dbLabel() {
  const url = process.env.DATABASE_URL || '';
  const m = url.match(/@([^/:?]+)/);
  return m ? m[1] : '(DATABASE_URL from .env)';
}

async function main() {
  const variants = phoneVariants(rawPhone);
  if (!variants) {
    console.error('Usage: node scripts/dev/delete-customer.js <10-digit mobile> [--confirm]');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    console.log(`Database: ${dbLabel()}`);
    const customer = await prisma.customer.findFirst({
      where: { OR: variants.map((phone) => ({ phone })) },
      include: {
        schemes: {
          include: {
            payments: { orderBy: { installment_number: 'asc' } },
            _count: { select: { paymentAttempts: true, redeemedInvoices: true } },
          },
        },
        _count: {
          select: {
            otps: true,
            invoices: true,
            invoicePayments: true,
            counterOutwards: true,
            whatsappDeliveries: true,
            deletionRequests: true,
          },
        },
      },
    });

    if (!customer) {
      console.log(`No customer found with mobile ${rawPhone}. Nothing to delete.`);
      return;
    }

    const c = customer._count;
    console.log('\nCustomer:');
    console.log(`  ${customer.full_name || '(no name)'} | ${customer.phone} | id ${customer.id}`);

    const blockers = [];
    if (c.invoices > 0) blockers.push(`${c.invoices} jewellery bill(s)`);
    if (c.invoicePayments > 0) blockers.push(`${c.invoicePayments} bill payment(s)`);
    if (c.counterOutwards > 0) blockers.push(`${c.counterOutwards} selling-counter record(s)`);
    const redeemed = customer.schemes.reduce((n, s) => n + s._count.redeemedInvoices, 0);
    if (redeemed > 0) blockers.push(`${redeemed} bill(s) that redeemed a scheme`);
    if (blockers.length > 0) {
      console.log(`\nNOT DELETED: this customer has ${blockers.join(', ')}. Real sales records must not be removed.`);
      process.exitCode = 1;
      return;
    }

    let paymentCount = 0;
    let paidTotal = 0;
    console.log(`\nSchemes (${customer.schemes.length}):`);
    for (const s of customer.schemes) {
      console.log(
        `  ${s.scheme_number} | ${s.status} | ${s.total_installments_paid} paid | INR ${s.total_amount_paid} | ${s._count.paymentAttempts} payment attempt(s)`,
      );
      for (const p of s.payments) {
        paymentCount += 1;
        paidTotal += p.amount;
        console.log(
          `     - #${p.installment_number} receipt ${p.receipt_number} | INR ${p.amount} | ${p.payment_status} | ${p.paid_at.toISOString().slice(0, 10)}`,
        );
      }
    }
    console.log(
      `\nAlso removed: ${c.otps} OTP record(s), ${c.whatsappDeliveries} WhatsApp delivery record(s), ${c.deletionRequests} deletion request(s).`,
    );

    if (!confirm) {
      console.log('\nDRY RUN - nothing was deleted.');
      console.log(`To delete permanently, run again with --confirm:\n  node scripts/dev/delete-customer.js ${rawPhone} --confirm`);
      return;
    }

    const schemeIds = customer.schemes.map((s) => s.id);
    await prisma.$transaction(async (tx) => {
      await tx.whatsAppDeliveryAttempt.deleteMany({ where: { customer_id: customer.id } });
      await tx.schemePaymentAttempt.deleteMany({ where: { scheme_id: { in: schemeIds } } });
      await tx.schemePayment.deleteMany({
        where: { OR: [{ scheme_id: { in: schemeIds } }, { customer_id: customer.id }] },
      });
      await tx.scheme.deleteMany({ where: { customer_id: customer.id } });
      await tx.customerDeletionRequest.deleteMany({ where: { customer_id: customer.id } });
      await tx.customerOtp.deleteMany({ where: { customer_id: customer.id } });
      await tx.customer.delete({ where: { id: customer.id } });
      await tx.auditLog.create({
        data: {
          action: 'CUSTOMER_DELETED_TEST_DATA',
          record_type: 'Customer',
          record_id: customer.id,
          old_values: {
            phone: customer.phone,
            name: customer.full_name,
            schemes: customer.schemes.map((s) => s.scheme_number),
            schemePayments: paymentCount,
            paidTotal,
          },
          reason: 'Duplicate/test customer removed with scheme-delete script',
        },
      });
    });

    console.log(
      `\nDELETED: customer ${customer.phone}, ${customer.schemes.length} scheme(s), ${paymentCount} payment(s) (INR ${paidTotal}). An audit log entry was recorded.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Failed:', err.message || err);
  process.exit(1);
});
