// Extra test data for the browser tests of the CMS (saraappcms/e2e), after prisma/seed.ts:
// a bill that waits for the cashier. In the CMS that takes a purchase, tagging, dispatch and a Special-Day permission.
import { PrismaClient } from '@prisma/client';
import { assertTestDatabase } from '../../saraappcms/e2e/support/safety.mjs';

// Before Prisma connects: started alone, this file would use the database of .env
assertTestDatabase(process.env.DATABASE_URL ?? '');

const prisma = new PrismaClient();
try {
  const manager = await prisma.user.findUniqueOrThrow({
    where: { email: 'manager@sara.com' },
    include: { branchAssignments: { where: { status: 'ACTIVE' } } },
  });
  const customer = await prisma.customer.create({ data: { phone: '+919800000001', full_name: 'E2E Pending' } });
  await prisma.jewelleryInvoice.create({
    data: {
      invoice_number: 'E2E-PENDING-1',
      customer_id: customer.id,
      branch_id: manager.branchAssignments[0].branch_id,
      prepared_by_id: manager.id,
      status: 'PENDING',
      is_finalized: false,
      finalized_at: null,
      subtotal: 79520,
      making_charges_total: 8520,
      gst_amount: 2386,
      total_amount: 81906,
      balance_due: 81906,
      total_gold_weight_gm: 10,
      items: {
        create: {
          item_name: 'Test Ring', gross_weight_gm: 10, net_weight_gm: 10, rate_per_gm: 7100,
          metal_value: 71000, making_charge: 8520, gst_amount: 2386, line_total: 81906,
        },
      },
    },
  });
  console.log('Browser test data added');
} finally {
  await prisma.$disconnect();
}
