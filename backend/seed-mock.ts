import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Insert Categories
  const cats = ['rings', 'necklaces', 'earrings', 'bangles', 'mangalsutra'];
  for (const c of cats) {
    await prisma.category.upsert({
      where: { slug: c },
      update: {},
      create: { name: c.charAt(0).toUpperCase() + c.slice(1), slug: c },
    });
  }

  // Insert Collections
  const cols = ['Solitaire Dreams', 'Royal Heritage', 'Daily Luxury', 'Modern Elegance'];
  for (const c of cols) {
    const slug = c.toLowerCase().replace(/ /g, '-');
    await prisma.collection.upsert({
      where: { slug },
      update: {},
      create: { name: c, slug },
    });
  }

  // Insert Branches
  const branches = [
    { name: 'SARA Gandevikar Jewellers - Gold Section', city: 'Dandia Bazar, Vadodara' },
    { name: 'SARA Gandevikar Jewellers - Waghodia Road', city: 'Waghodia Road, Vadodara' },
    { name: 'SARA GANDEVIKAR JEWELLERS - SILVER SECTION', city: 'Dandia Bazaar, Vadodara' },
  ];
  for (const b of branches) {
    const existing = await prisma.branch.findFirst({ where: { name: b.name } });
    if (!existing) {
      await prisma.branch.create({ data: { name: b.name, city: b.city } });
    }
  }

  const MOCK_PRODUCTS = [
  {
    sku: 'SG-RG-0104',
    slug: 'solitaire-heritage-diamond-ring',
    name: 'Solitaire Heritage Diamond Ring',
    description: 'Mastercrafted in 18K Yellow Gold with a brilliant-cut center diamond framed by pavé halo accents. Hallmarked and certified.',
    category: 'rings',
    collection: 'Solitaire Dreams',
    material: 'DIAMOND',
    purity: '18K',
    grossWeight: 4.85,
    diamondWeightCarat: 0.85,
    images: [
      'https://images.unsplash.com/photo-1605100804763-247f67b3557e?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1603561591411-07134e71a2a9?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 2 },
      { branchName: 'SARA Gandevikar Jewellers - Waghodia Road', inStock: true, quantity: 1 },
    ],
  },
  {
    sku: 'SG-NK-0291',
    slug: 'royal-kundan-bridal-choker-set',
    name: 'Royal Kundan & Polki Choker Set',
    description: 'Exquisite 22K Gold handcrafted bridal choker accented with emerald beads, natural polki diamonds, and delicate pearls.',
    category: 'necklaces',
    collection: 'Royal Heritage',
    material: 'GOLD',
    purity: '22K',
    grossWeight: 54.2,
    images: [
      'https://images.unsplash.com/photo-1599643478518-a784e5dc4c8f?auto=format&fit=crop&w=800&q=80',
      'https://images.unsplash.com/photo-1535632066927-ab7c9ab60908?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 1 },
    ],
  },
  {
    sku: 'SG-BG-0883',
    slug: 'antique-temple-kada-pair',
    name: 'Antique Nakshi Temple Kada (Pair)',
    description: 'Sculpted by master craftsmen depicting Lakshmi motifs in 22K antique gold finish. Heavy filigree detailing and screw locking.',
    category: 'bangles',
    collection: 'Royal Heritage',
    material: 'GOLD',
    purity: '22K',
    grossWeight: 42.0,
    images: [
      'https://images.unsplash.com/photo-1611591475871-33238ca7f1d4?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 2 },
      { branchName: 'SARA Gandevikar Jewellers - Waghodia Road', inStock: true, quantity: 1 },
    ],
  },
  {
    sku: 'SG-ER-0452',
    slug: 'diamond-cascade-chandelier-earrings',
    name: 'Diamond Cascade Chandelier Earrings',
    description: 'Modern art deco chandelier earrings adorned with pear and round diamonds set in 18K White Gold.',
    category: 'earrings',
    collection: 'Solitaire Dreams',
    material: 'DIAMOND',
    purity: '18K',
    grossWeight: 8.6,
    diamondWeightCarat: 1.45,
    images: [
      'https://images.unsplash.com/photo-1630019852942-f89202989a59?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: false,
    branchAvailability: [
      { branchName: 'SARA GANDEVIKAR JEWELLERS - SILVER SECTION', inStock: true, quantity: 1 },
    ],
  },
  {
    sku: 'SG-MS-0118',
    slug: 'auspicious-swarovski-mangalsutra',
    name: 'Auspicious Heritage Gold Mangalsutra',
    description: 'Traditional black bead chain with a handcrafted 22K floral motif gold pendant. Designed for everyday grace and auspicious sanctity.',
    category: 'mangalsutra',
    collection: 'Daily Luxury',
    material: 'GOLD',
    purity: '22K',
    grossWeight: 14.2,
    images: [
      'https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 3 },
    ],
  },
  {
    sku: 'SG-RG-0320',
    slug: 'platinum-diamond-eternity-band',
    name: 'Platinum & Diamond Eternity Band',
    description: '950 Pure Platinum band set with micro-pavé round brilliant diamonds all around. Engineered for durability and comfort fit.',
    category: 'rings',
    collection: 'Modern Elegance',
    material: 'PLATINUM',
    purity: '950 Platinum',
    grossWeight: 5.2,
    diamondWeightCarat: 0.65,
    images: [
      'https://images.unsplash.com/photo-1603561591411-07134e71a2a9?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: false,
    branchAvailability: [
      { branchName: 'SARA GANDEVIKAR JEWELLERS - SILVER SECTION', inStock: true, quantity: 2 },
    ],
  },
  {
    sku: 'SG-NK-0512',
    slug: 'bridal-polki-haar-necklace',
    name: 'Bridal Polki Haar Necklace Set',
    description: 'Statement bridal haar in 22K gold adorned with uncut polki diamonds, emerald drops, and seed pearls. A true Vadodara heritage piece.',
    category: 'necklaces',
    collection: 'Royal Heritage',
    material: 'GOLD',
    purity: '22K',
    grossWeight: 68.5,
    diamondWeightCarat: 3.20,
    images: [
      'https://images.unsplash.com/photo-1611591437281-460bfbe1220a?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 1 },
    ],
  },
  {
    sku: 'SG-ER-0677',
    slug: 'chandba-jhumka-gold-earrings',
    name: 'Chandbali Jhumka Gold Earrings',
    description: 'Classic 22K gold chandbali jhumka earrings with delicate filigree work, ruby meenakari, and a cascading pearl drop. Hallmarked 916.',
    category: 'earrings',
    collection: 'Daily Luxury',
    material: 'GOLD',
    purity: '22K',
    grossWeight: 11.8,
    images: [
      'https://images.unsplash.com/photo-1630019852942-f89202989a59?auto=format&fit=crop&w=800&q=80',
    ],
    isFeatured: true,
    branchAvailability: [
      { branchName: 'SARA Gandevikar Jewellers - Gold Section', inStock: true, quantity: 3 },
      { branchName: 'SARA Gandevikar Jewellers - Waghodia Road', inStock: true, quantity: 2 },
    ],
  },
  ];

  const MOCK_SKUS = MOCK_PRODUCTS.map(p => p.sku);
  await prisma.productImage.deleteMany({ where: { product: { sku: { in: MOCK_SKUS } } } });
  await prisma.productComponent.deleteMany({ where: { product: { sku: { in: MOCK_SKUS } } } });
  await prisma.productBranch.deleteMany({ where: { product: { sku: { in: MOCK_SKUS } } } });
  await prisma.product.deleteMany({ where: { sku: { in: MOCK_SKUS } } });

  for (const prod of MOCK_PRODUCTS) {
    const cat = await prisma.category.findUnique({ where: { slug: prod.category } });
    const col = prod.collection ? await prisma.collection.findUnique({ where: { slug: prod.collection.toLowerCase().replace(/ /g, '-') } }) : null;

    const createdProd = await prisma.product.create({
      data: {
        sku: prod.sku,
        slug: prod.slug,
        name: prod.name,
        description: prod.description,
        status: 'ACTIVE',
        is_featured: prod.isFeatured,
        category_id: cat?.id,
        collection_id: col?.id,
      },
    });

    if (createdProd) {
      // Components
      await prisma.productComponent.create({
        data: {
          product_id: createdProd.id,
          component_type: 'METAL',
          material: prod.material,
          purity: prod.purity,
          weight: prod.grossWeight,
          weight_unit: 'GM',
        }
      });
      if (prod.diamondWeightCarat) {
        await prisma.productComponent.create({
          data: {
            product_id: createdProd.id,
            component_type: 'DIAMOND',
            weight: prod.diamondWeightCarat,
            weight_unit: 'CT',
          }
        });
      }

      // Images
      for (const [idx, img] of prod.images.entries()) {
        await prisma.productImage.create({
          data: {
            product_id: createdProd.id,
            image_url: img,
            sort_order: idx,
            is_primary: idx === 0,
          }
        });
      }

      // Branches
      for (const b of prod.branchAvailability) {
        const branchRecord = await prisma.branch.findFirst({ where: { name: b.branchName } });
        if (branchRecord) {
          await prisma.productBranch.create({
            data: {
              product_id: createdProd.id,
              branch_id: branchRecord.id,
              stock_quantity: b.quantity,
              availability_status: b.inStock ? 'ACTIVE' : 'INACTIVE',
            }
          });
        }
      }
      console.log(`Successfully created ${prod.sku}`);
    }
  }

  console.log("Mock data seeded successfully.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
