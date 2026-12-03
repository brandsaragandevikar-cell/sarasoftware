const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function cleanup() {
  const images = await prisma.productImage.findMany();
  let deleted = 0;
  for (const img of images) {
    if (img.image_url.match(/\/uploads\/products\/\d{13}-/)) {
      await prisma.productImage.delete({ where: { id: img.id } });
      deleted++;
    }
  }
  console.log(`Deleted ${deleted} stale images with timestamps.`);
}

cleanup().catch(console.error).finally(() => prisma.$disconnect());
