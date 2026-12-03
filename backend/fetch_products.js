const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const products = await prisma.product.findMany({
      include: { category: true, collection: true, images: true, components: true }
    });
    console.log('Products fetched count:', products.length);
  } catch (e) {
    console.error('Error fetching products:', e);
  }
}
main().finally(() => prisma.$disconnect());
