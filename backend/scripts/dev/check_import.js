const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
prisma.productImport.findMany({take: 1, orderBy: { created_at: 'desc' }}).then(r => console.log(JSON.stringify(r, null, 2))).finally(() => { process.exit(0); });
