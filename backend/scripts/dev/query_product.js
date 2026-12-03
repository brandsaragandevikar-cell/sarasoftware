const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.product.findUnique({
  where: { sku: 'GLK-3952' },
  include: { images: true }
}).then(p => { console.log(JSON.stringify(p, null, 2)); process.exit(0); })
  .catch(e => { console.error(e); process.exit(1); });
