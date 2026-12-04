import { PrismaClient, Role, Status, AssignmentStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function seedSchemesAndStaff() {
  console.log('🌱 Seeding Suvarna Samruddhi Scheme Type and Employee Roster...');

  // 1. Upsert Sara Suvarna Samruddhi Scheme Type
  const schemeType = await prisma.schemeType.upsert({
    where: { code: 'SUVARNA_SAMRUDDHI' },
    update: {
      name: 'Sara Suvarna Samruddhi',
      description: '10-Installment Gold SIP Scheme (11th Month Maturity with 80% Bonus) and 22K gold rate locking.',
      duration_months: 10,
      min_installment: 1000,
      max_installment: 20000,
      installment_step: 1000,
      maturity_bonus_percentage: 80,
      metal_purity: '22K',
      due_day_start: 1,
      due_day_end: 10,
      grace_day_end: 15,
      terms_version: 'v1.0',
      terms_text:
        'Pay 10 fixed monthly installments (₹1,000 to ₹20,000, in multiples of ₹1,000) between the 1st and 10th of each month (grace period up to the 15th). On completion of 10 installments, the scheme matures on the last day of that month and 80% of one monthly installment is credited on the 1st of the following month.',
      cancellation_policy:
        'If you discontinue the scheme before completing all required installments (or miss payment past the 15th grace date), you will receive only the total principal amount paid. You will not be eligible for accumulated gold weight or the 80% showroom-paid benefit.',
      status: Status.ACTIVE,
    },
    create: {
      code: 'SUVARNA_SAMRUDDHI',
      name: 'Sara Suvarna Samruddhi',
      description: '10-Installment Gold SIP Scheme (11th Month Maturity with 80% Bonus) and 22K gold rate locking.',
      duration_months: 10,
      min_installment: 1000,
      max_installment: 20000,
      installment_step: 1000,
      maturity_bonus_percentage: 80,
      metal_purity: '22K',
      due_day_start: 1,
      due_day_end: 10,
      grace_day_end: 15,
      terms_version: 'v1.0',
      terms_text:
        'Pay 10 fixed monthly installments (₹1,000 to ₹20,000, in multiples of ₹1,000) between the 1st and 10th of each month (grace period up to the 15th). On completion of 10 installments, the scheme matures on the last day of that month and 80% of one monthly installment is credited on the 1st of the following month.',
      cancellation_policy:
        'If you discontinue the scheme before completing all required installments (or miss payment past the 15th grace date), you will receive only the total principal amount paid. You will not be eligible for accumulated gold weight or the 80% showroom-paid benefit.',
      status: Status.ACTIVE,
    },
  });
  console.log(`✅ SchemeType seeded: ${schemeType.name} (${schemeType.code})`);

  // 2. Fetch or update Admin user
  const admin = await prisma.user.findFirst({ where: { role: Role.SUPER_ADMIN } });
  if (admin && !admin.employee_code) {
    await prisma.user.update({
      where: { id: admin.id },
      data: { employee_code: 'EMP-ADM01' },
    });
  }

  // 3. Update staff employee codes
  const manager = await prisma.user.findFirst({ where: { role: Role.MANAGER } });
  if (manager) {
    await prisma.user.update({
      where: { id: manager.id },
      data: { employee_code: 'EMP-MGR01' },
    });
  }

  const sales = await prisma.user.findFirst({ where: { role: Role.SALES_EXECUTIVE } });
  if (sales) {
    await prisma.user.update({
      where: { id: sales.id },
      data: { employee_code: 'EMP-SE01' },
    });
  }

  const cashier = await prisma.user.findFirst({ where: { role: Role.CASHIER } });
  if (cashier) {
    await prisma.user.update({
      where: { id: cashier.id },
      data: { employee_code: 'EMP-CS01' },
    });
  }

  // 4. Assign staff to Waghodia branch
  const wagBranch = await prisma.branch.findFirst({ where: { code: 'WAG' } });
  if (wagBranch && admin) {
    if (sales) {
      const existingSalesBranch = await prisma.employeeBranch.findFirst({
        where: { employee_id: sales.id, branch_id: wagBranch.id, status: AssignmentStatus.ACTIVE },
      });
      if (!existingSalesBranch) {
        await prisma.employeeBranch.create({
          data: {
            employee_id: sales.id,
            branch_id: wagBranch.id,
            role: Role.SALES_EXECUTIVE,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_by_admin_id: admin.id,
          },
        });
      }
    }

    if (cashier) {
      const existingCashierBranch = await prisma.employeeBranch.findFirst({
        where: { employee_id: cashier.id, branch_id: wagBranch.id, status: AssignmentStatus.ACTIVE },
      });
      if (!existingCashierBranch) {
        await prisma.employeeBranch.create({
          data: {
            employee_id: cashier.id,
            branch_id: wagBranch.id,
            role: Role.CASHIER,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_by_admin_id: admin.id,
          },
        });
      }
    }

    if (manager) {
      const existingManagerBranch = await prisma.employeeBranch.findFirst({
        where: { employee_id: manager.id, branch_id: wagBranch.id, status: AssignmentStatus.ACTIVE },
      });
      if (!existingManagerBranch) {
        await prisma.employeeBranch.create({
          data: {
            employee_id: manager.id,
            branch_id: wagBranch.id,
            role: Role.MANAGER,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_by_admin_id: admin.id,
          },
        });
      }
    }
  }

  console.log('✅ Staff roster and branch assignments seeded successfully.');
}

seedSchemesAndStaff()
  .catch((e) => {
    console.error('❌ Error seeding schemes and staff:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
