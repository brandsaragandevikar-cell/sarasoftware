const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const products = await prisma.product.findMany({ include: { category: true } });
  const result = products.map(p => ({ 
    name: p.name, 
    categoryId: p.category_id,
    categoryName: p.category?.name 
  }));
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
