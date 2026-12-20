import {
  PrismaClient,
  Role,
  Status,
  ComponentType,
  AssignmentStatus,
  DepartmentType,
  DocumentSeriesType,
  RoundingMode,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // 1. Create or upsert Super Admin user
  // Production: password comes from SEED_ADMIN_PASSWORD. Local dev falls back to 'admin123'.
  const seedPassword = process.env.SEED_ADMIN_PASSWORD || (process.env.NODE_ENV === 'production' ? '' : 'admin123');
  if (!seedPassword) throw new Error('SEED_ADMIN_PASSWORD must be set to seed users in production');
  const adminPasswordHash = await bcrypt.hash(seedPassword, 10);
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@sara.com' },
    update: {
      password_hash: adminPasswordHash,
      role: Role.SUPER_ADMIN,
      status: Status.ACTIVE,
    },
    create: {
      name: 'Super Admin',
      email: 'admin@sara.com',
      mobile: '+919876543210',
      password_hash: adminPasswordHash,
      role: Role.SUPER_ADMIN,
      status: Status.ACTIVE,
    },
  });
  console.log(`✅ Admin user seeded: ${adminUser.email}`);

  const opsAdminUser = await prisma.user.upsert({
    where: { email: 'opsadmin@sara.com' },
    update: {
      password_hash: adminPasswordHash,
      role: Role.ADMIN,
      status: Status.ACTIVE,
    },
    create: {
      name: 'Operations Admin',
      email: 'opsadmin@sara.com',
      mobile: '+919876543219',
      password_hash: adminPasswordHash,
      role: Role.ADMIN,
      employee_code: 'EMP-ADM02',
      status: Status.ACTIVE,
    },
  });
  console.log(`✅ Operations Admin seeded: ${opsAdminUser.email}`);

  // 2. Seed Initial Metal Rates
  const initialRates = [
    // Gold & Platinum per 10 gm, Silver per 1 kg, Diamond per carat (same as CMS > Live Rates)
    { material: 'GOLD', purity: '24K', rate: 78000, unit: '10GM' },
    { material: 'GOLD', purity: '22K', rate: 71000, unit: '10GM' },
    { material: 'GOLD', purity: '18K', rate: 60000, unit: '10GM' },
    { material: 'SILVER', purity: '92.5', rate: 90000, unit: 'KG' },
    { material: 'PLATINUM', purity: '950', rate: 32000, unit: '10GM' },
    { material: 'DIAMOND', purity: 'VVS-EF', rate: 50000, unit: 'CT' },
    { material: 'DIAMOND', purity: 'VS-GH', rate: 0, unit: 'CT' },
    { material: 'DIAMOND', purity: 'SI-IJ', rate: 0, unit: 'CT' },
    // Used for diamonds saved without a quality
    { material: 'DIAMOND', purity: 'STANDARD', rate: 50000, unit: 'CT' },
  ];

  for (const r of initialRates) {
    const existing = await prisma.metalRate.findFirst({
      where: { material: r.material, purity: r.purity, is_active: true },
    });

    if (!existing) {
      const createdRate = await prisma.metalRate.create({
        data: {
          material: r.material,
          purity: r.purity,
          rate: r.rate,
          unit: r.unit,
          currency: 'INR',
          created_by: adminUser.id,
          is_active: true,
        },
      });

      await prisma.priceHistory.create({
        data: {
          rate_id: createdRate.id,
          old_rate: r.rate,
          new_rate: r.rate,
          reason: 'Initial market rate seed',
          changed_by: adminUser.id,
        },
      });
    }
  }
  console.log('✅ Initial bullion and metal rates seeded.');

  // 3. Seed Initial Categories
  const categories = [
    { name: 'Rings', slug: 'rings', description: 'Traditional & modern gold and diamond rings', sort_order: 1 },
    { name: 'Necklaces', slug: 'necklaces', description: 'Bridal chokers, haar, and daily wear necklaces', sort_order: 2 },
    { name: 'Bangles & Bracelets', slug: 'bangles-bracelets', description: 'Kadas, patlis, and modern diamond bracelets', sort_order: 3 },
    { name: 'Earrings', slug: 'earrings', description: 'Jhumkis, studs, chandbalis, and drops', sort_order: 4 },
    { name: 'Coins & Bullion', slug: 'coins-bullion', description: 'Certified 24K gold and silver coins and bars', sort_order: 5 },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: {
        ...cat,
        status: Status.ACTIVE,
      },
    });
  }
  console.log('✅ Categories seeded.');

  // 4. Seed Initial Collections
  const collections = [
    { name: 'Bridal 2026', slug: 'bridal-2026', description: 'Grand heritage wedding jewellery', sort_order: 1 },
    { name: 'Heritage Temple', slug: 'heritage-temple', description: 'Ancient artisan handcrafted temple jewellery', sort_order: 2 },
    { name: 'Daily Radiance', slug: 'daily-radiance', description: 'Lightweight contemporary gold & diamond everyday wear', sort_order: 3 },
  ];

  for (const col of collections) {
    await prisma.collection.upsert({
      where: { slug: col.slug },
      update: {},
      create: {
        ...col,
        status: Status.ACTIVE,
      },
    });
  }
  console.log('✅ Collections seeded.');

  // 5. Seed Initial Showroom Branches
  const branches = [
    {
      code: 'GLD',
      name: 'SARA GANDEVIKAR JEWELLERS - Gold Section',
      address: 'Dandia Bazar & Waghodia Road',
      city: 'Vadodara',
      phone: '+91 99133 87779',
      is_main_hub: true,
      status: Status.ACTIVE,
    },
    {
      code: 'SLV',
      name: 'SARA GANDEVIKAR JEWELLERS - SILVER SECTION',
      address: 'Mandar Square, Dandia Bazaar Rd, next to Siddivinayak Temple',
      city: 'Vadodara',
      phone: '+91 99133 87779',
      is_main_hub: false,
      status: Status.ACTIVE,
    },
    {
      code: 'WAG',
      name: 'SARA GANDEVIKAR JEWELLERS- WAGHODIA ROAD',
      address: 'Vrundavan Cross Road, Nr. SBI Bank, Waghodia Rd',
      city: 'Vadodara',
      phone: '+91 99133 87779',
      is_main_hub: false,
      status: Status.ACTIVE,
    },
  ];

  const existingBranchCount = await prisma.branch.count();
  if (existingBranchCount === 0) {
    for (const b of branches) {
      await prisma.branch.upsert({
        where: { code: b.code },
        update: { is_main_hub: b.is_main_hub },
        create: b,
      });
    }
  } else {
    await prisma.branch.updateMany({
      where: { code: { in: ['MAIN', 'GLD'] } },
      data: { is_main_hub: true },
    });
  }
  console.log('✅ Showroom branches seeded.');

  // 5B. Seed MAIN Hub Departments, Branch Selling Counters, Suppliers, PurityMaster, DocumentSeries & BillingConfig
  const allBranches = await prisma.branch.findMany({ where: { status: Status.ACTIVE } });
  const mainHub =
    allBranches.find((b) => b.is_main_hub) ||
    allBranches.find((b) => b.code === 'MAIN' || b.code === 'GLD') ||
    allBranches[0];

  let mainPurchaseDeptId: string | undefined;
  let mainBarcodeDeptId: string | undefined;

  if (mainHub) {
    const purchaseDept = await prisma.department.upsert({
      where: { branch_id_code: { branch_id: mainHub.id, code: 'PURCHASE' } },
      update: { name: 'MAIN Purchase Department', type: DepartmentType.PURCHASE, status: Status.ACTIVE },
      create: {
        branch_id: mainHub.id,
        code: 'PURCHASE',
        name: 'MAIN Purchase Department',
        type: DepartmentType.PURCHASE,
        status: Status.ACTIVE,
      },
    });
    mainPurchaseDeptId = purchaseDept.id;

    const barcodeDept = await prisma.department.upsert({
      where: { branch_id_code: { branch_id: mainHub.id, code: 'BARCODE' } },
      update: { name: 'MAIN Barcode Department', type: DepartmentType.BARCODE, status: Status.ACTIVE },
      create: {
        branch_id: mainHub.id,
        code: 'BARCODE',
        name: 'MAIN Barcode Department',
        type: DepartmentType.BARCODE,
        status: Status.ACTIVE,
      },
    });
    mainBarcodeDeptId = barcodeDept.id;
  }

  for (const br of allBranches) {
    await prisma.sellingCounter.upsert({
      where: { branch_id_code: { branch_id: br.id, code: 'CTR-01' } },
      update: { status: Status.ACTIVE },
      create: {
        branch_id: br.id,
        code: 'CTR-01',
        name: `${br.code} Gold Counter 1`,
        status: Status.ACTIVE,
      },
    });
    await prisma.sellingCounter.upsert({
      where: { branch_id_code: { branch_id: br.id, code: 'CTR-02' } },
      update: { status: Status.ACTIVE },
      create: {
        branch_id: br.id,
        code: 'CTR-02',
        name: `${br.code} Bridal Counter 2`,
        status: Status.ACTIVE,
      },
    });
  }

  const suppliers = [
    {
      code: 'SUP-001',
      name: 'Shree Suvarna Gold Craft Pvt. Ltd.',
      contact_person: 'Mahesh Soni',
      phone: '+919825011223',
      city: 'Ahmedabad',
      gstin: '24AABCS1429B1Z5',
    },
    {
      code: 'SUP-002',
      name: 'Navratna Heritage Jewellery Mfg',
      contact_person: 'Harish Zaveri',
      phone: '+919825044556',
      city: 'Surat',
      gstin: '24AABCN8871C1Z9',
    },
  ];
  for (const sup of suppliers) {
    await prisma.supplier.upsert({
      where: { code: sup.code },
      update: {},
      create: { ...sup, status: Status.ACTIVE },
    });
  }

  const purities = [
    { material: 'GOLD', purity: '24K', fineness_pct: 99.9, display_order: 1 },
    { material: 'GOLD', purity: '22K', fineness_pct: 91.6, display_order: 2 },
    { material: 'GOLD', purity: '20K', fineness_pct: 83.3, display_order: 3 },
    { material: 'GOLD', purity: '18K', fineness_pct: 75.0, display_order: 4 },
    { material: 'GOLD', purity: '14K', fineness_pct: 58.5, display_order: 5 },
    { material: 'GOLD', purity: '9K', fineness_pct: 37.5, display_order: 6 },
    { material: 'SILVER', purity: '999', fineness_pct: 99.9, display_order: 7 },
    { material: 'SILVER', purity: '92.5', fineness_pct: 92.5, display_order: 8 },
    { material: 'PLATINUM', purity: '950', fineness_pct: 95.0, display_order: 9 },
    { material: 'DIAMOND', purity: 'VVS-EF', fineness_pct: 100, display_order: 10 },
    { material: 'DIAMOND', purity: 'VS-GH', fineness_pct: 100, display_order: 11 },
    { material: 'DIAMOND', purity: 'SI-IJ', fineness_pct: 100, display_order: 12 },
    { material: 'DIAMOND', purity: 'STANDARD', fineness_pct: 100, display_order: 13 },
  ];
  for (const p of purities) {
    await prisma.purityMaster.upsert({
      where: { material_purity: { material: p.material, purity: p.purity } },
      update: {},
      create: { ...p, status: Status.ACTIVE },
    });
  }

  const defaultSeries: Array<{ doc_type: DocumentSeriesType; prefix: string }> = [
    { doc_type: DocumentSeriesType.PURCHASE_INWARD, prefix: 'PINV' },
    { doc_type: DocumentSeriesType.BARCODE_INWARD, prefix: 'BINW' },
    { doc_type: DocumentSeriesType.BARCODE_OUTWARD, prefix: 'BOUT' },
    { doc_type: DocumentSeriesType.COUNTER_INWARD, prefix: 'CINW' },
    { doc_type: DocumentSeriesType.COUNTER_OUTWARD, prefix: 'COUT' },
    { doc_type: DocumentSeriesType.SALES_INVOICE, prefix: 'INV' },
    { doc_type: DocumentSeriesType.INVOICE_REVERSAL, prefix: 'REV' },
  ];
  for (const s of defaultSeries) {
    const existingSeries = await prisma.documentSeries.findFirst({
      where: { branch_id: null, doc_type: s.doc_type, fiscal_year: '2026-27' },
    });
    if (!existingSeries) {
      await prisma.documentSeries.create({
        data: {
          branch_id: null,
          doc_type: s.doc_type,
          prefix: s.prefix,
          fiscal_year: '2026-27',
          next_seq: 1,
          padding: 5,
        },
      });
    }
  }

  const existingGlobalConfig = await prisma.billingConfig.findFirst({
    where: { branch_id: null },
  });
  if (!existingGlobalConfig) {
    await prisma.billingConfig.create({
      data: {
        branch_id: null,
        default_gst_rate: 3,
        rounding_mode: RoundingMode.NEAREST_RUPEE,
        default_making_charge_pct: 12,
        allow_manual_rate_override: true,
        require_customer_phone: true,
        require_supervisor_for_reversal: true,
        reversal_window_days: 30,
        whatsapp_enabled: true,
      },
    });
  }
  console.log('✅ Departments, Selling Counters, Suppliers, Purities & BillingConfig seeded.');

  // 6. Seed Sample Showcase Product
  const ringCategory = await prisma.category.findUnique({ where: { slug: 'rings' } });
  const bridalCollection = await prisma.collection.findUnique({ where: { slug: 'bridal-2026' } });
  const flagshipBranch = await prisma.branch.findFirst({ where: { city: 'Vadodara' } });

  const sampleSku = 'SARA-RG-001';
  const existingProduct = await prisma.product.findUnique({ where: { sku: sampleSku } });

  if (!existingProduct && ringCategory && bridalCollection) {
    const product = await prisma.product.create({
      data: {
        sku: sampleSku,
        name: 'Gandevikar Royal Peacock 22K Gold Ring',
        slug: 'gandevikar-royal-peacock-22k-gold-ring',
        description: 'Exquisitely handcrafted 22 karat gold ring inspired by Gujarat royal heritage peacock motifs with fine enamel accents.',
        short_description: '22K Royal Peacock Gold Ring with subtle diamond accent',
        category_id: ringCategory.id,
        collection_id: bridalCollection.id,
        is_featured: true,
        status: Status.ACTIVE,
        components: {
          create: [
            {
              component_type: ComponentType.METAL,
              material: 'GOLD',
              purity: '22K',
              weight: 6.5,
              weight_unit: 'GM',
              rate_source: 'GOLD_22K',
            },
            {
              component_type: ComponentType.DIAMOND,
              material: 'DIAMOND',
              purity: 'VVS-EF',
              weight: 0.15,
              weight_unit: 'CT',
              rate_source: 'DIAMOND',
            },
            {
              component_type: ComponentType.MAKING,
              percentage_charge: 12, // 12% making charge on metal
            },
            {
              component_type: ComponentType.STONE,
              fixed_charge: 1500, // Enamel & gemstone setting charge
            },
          ],
        },
        images: {
          create: [
            {
              image_url: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&q=80&w=800',
              thumbnail_url: 'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&q=80&w=200',
              alt_text: 'Gandevikar Royal Peacock 22K Gold Ring',
              sort_order: 1,
              is_primary: true,
            },
          ],
        },
      },
    });

    if (flagshipBranch) {
      await prisma.productBranch.create({
        data: {
          product_id: product.id,
          branch_id: flagshipBranch.id,
          stock_quantity: 3,
          availability_status: Status.ACTIVE,
        },
      });
    }

    console.log(`✅ Sample showcase product seeded: ${product.name} (${product.sku})`);
  }

  // 7. Seed Demo Role Accounts for CMS & Mobile RBAC Verification
  const firstActiveBranch = await prisma.branch.findFirst({
    where: { status: Status.ACTIVE },
    orderBy: { created_at: 'asc' },
  });

  const demoStaffAccounts: Array<{
    name: string;
    email: string;
    mobile: string;
    role: Role;
    employeeCode: string;
    needsBranch: boolean;
    departmentId?: string;
  }> = [
    {
      name: 'Rajesh Shah (Manager)',
      email: 'manager@sara.com',
      mobile: '+919876543201',
      role: Role.MANAGER,
      employeeCode: 'EMP-MGR-001',
      needsBranch: true,
    },
    {
      name: 'Vikram Mehta (Supervisor)',
      email: 'supervisor@sara.com',
      mobile: '+919876543208',
      role: Role.SUPERVISOR,
      employeeCode: 'EMP-SUP-001',
      needsBranch: true,
    },
    {
      name: 'Suresh Trivedi (Purchase Op)',
      email: 'purchase@sara.com',
      mobile: '+919876543206',
      role: Role.PURCHASE_OPERATOR,
      employeeCode: 'EMP-PO-001',
      needsBranch: true,
      departmentId: mainPurchaseDeptId,
    },
    {
      name: 'Bhavesh Panchal (Barcode Op)',
      email: 'barcode@sara.com',
      mobile: '+919876543207',
      role: Role.BARCODE_OPERATOR,
      employeeCode: 'EMP-BO-001',
      needsBranch: true,
      departmentId: mainBarcodeDeptId,
    },
    {
      name: 'Pooja Patel (Sales Exec)',
      email: 'sales@sara.com',
      mobile: '+919876543202',
      role: Role.SALES_EXECUTIVE,
      employeeCode: 'EMP-SE-001',
      needsBranch: true,
    },
    {
      name: 'Amit Desai (Cashier)',
      email: 'cashier@sara.com',
      mobile: '+919876543203',
      role: Role.CASHIER,
      employeeCode: 'EMP-CS-001',
      needsBranch: true,
    },
    {
      name: 'Neha Joshi (Product Mgr)',
      email: 'products@sara.com',
      mobile: '+919876543204',
      role: Role.PRODUCT_MANAGER,
      employeeCode: 'EMP-PM-001',
      needsBranch: false,
    },
    {
      name: 'Kiran Parekh (Price Mgr)',
      email: 'pricing@sara.com',
      mobile: '+919876543205',
      role: Role.PRICE_MANAGER,
      employeeCode: 'EMP-PR-001',
      needsBranch: false,
    },
  ];

  for (const staff of demoStaffAccounts) {
    const userRecord = await prisma.user.upsert({
      where: { email: staff.email },
      update: {
        password_hash: adminPasswordHash,
        role: staff.role,
        status: Status.ACTIVE,
      },
      create: {
        name: staff.name,
        email: staff.email,
        mobile: staff.mobile,
        password_hash: adminPasswordHash,
        role: staff.role,
        employee_code: staff.employeeCode,
        status: Status.ACTIVE,
      },
    });

    if (staff.needsBranch && firstActiveBranch) {
      const targetBranchId = staff.departmentId && mainHub ? mainHub.id : firstActiveBranch.id;
      const existingAssignment = await prisma.employeeBranch.findFirst({
        where: { employee_id: userRecord.id, status: AssignmentStatus.ACTIVE },
      });
      if (!existingAssignment) {
        await prisma.employeeBranch.create({
          data: {
            employee_id: userRecord.id,
            branch_id: targetBranchId,
            department_id: staff.departmentId || null,
            role: staff.role,
            is_primary: true,
            status: AssignmentStatus.ACTIVE,
            assigned_by_admin_id: adminUser.id,
          },
        });
      }
    }
  }
  console.log('✅ Demo staff accounts for all RBAC roles seeded.');

  console.log('🎉 Database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
