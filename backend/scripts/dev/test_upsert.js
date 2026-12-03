const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const product = {
      sku: 'TEST-SKU',
      name: 'TEST Name',
      slug: 'test-name',
      description: null,
      short_description: null,
      status: 'ACTIVE',
      category_id: null,
      collection_id: null,
      metadata: {}
    };

    await prisma.product.upsert({
      where: { sku: product.sku },
      update: {
        sku: product.sku,
        name: product.name,
        slug: product.slug,
        is_deleted: false,
        status: 'ACTIVE',
        category_id: product.category_id,
        collection_id: product.collection_id,
        metadata: product.metadata,
      },
      create: {
        sku: product.sku,
        name: product.name,
        slug: product.slug,
        status: 'ACTIVE',
        category_id: product.category_id,
        collection_id: product.collection_id,
        metadata: product.metadata,
      }
    });
    console.log("Upsert succeeded");
  } catch (e) {
    console.error("Upsert failed:", e);
  }
}
main().finally(() => prisma.$disconnect());
