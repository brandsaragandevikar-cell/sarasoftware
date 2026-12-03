const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const imports = await prisma.productImport.findMany({
    orderBy: { started_at: 'desc' },
    take: 10,
    select: { file_name: true, status: true, total_records: true, success_count: true, error_count: true }
  });
  console.log(JSON.stringify(imports, null, 2));
}
main().finally(() => prisma.$disconnect());
