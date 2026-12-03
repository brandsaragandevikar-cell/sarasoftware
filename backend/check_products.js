const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const count = await prisma.product.count();
  const products = await prisma.product.findMany({ select: { sku: true, name: true, category_id: true } });
  console.log("Total products:", count);
  console.log("SKUs:", products.map(p => p.sku).join(', '));
}
main().finally(() => prisma.$disconnect());
