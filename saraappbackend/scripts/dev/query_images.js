const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.productImage.findMany({
  where: { image_url: { contains: '3952' } }
}).then(p => console.log(JSON.stringify(p, null, 2)))
  .catch(console.error)
  .finally(() => prisma.$disconnect());
