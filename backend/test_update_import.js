const { PrismaClient, Prisma } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  try {
    const imp = await prisma.productImport.findFirst({ where: { status: 'FAILED' } });
    if (!imp) return console.log("No import found");

    await prisma.productImport.update({
      where: { id: imp.id },
      data: {
        errors: Prisma.JsonNull
      }
    });
    console.log("Update succeeded");
  } catch (e) {
    console.error("Update failed:", e.message);
  }
}
main().finally(() => prisma.$disconnect());
