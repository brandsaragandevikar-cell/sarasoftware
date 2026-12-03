import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const renames = [
  { old: 'Broaches', new: 'Brooches' },
  { old: 'Kada', new: 'Kadas' },
  { old: 'Mang Tikka', new: 'Maang Tikka' },
  { old: 'Mangalsutra', new: 'Mangalsutras' },
  { old: 'Mangalsutra Pendant', new: 'Mangalsutra Pendants' },
  { old: 'Mini Set', new: 'Mini Sets' },
  { old: 'Mini Set Earring', new: 'Mini Set Earrings' },
  { old: 'Murti', new: 'Murtis' },
  { old: 'Nathni', new: 'Nathnis' },
  { old: 'Nazariya', new: 'Nazariyas' },
  { old: 'Necklace', new: 'Necklaces' },
  { old: 'Necklace Earrings', new: 'Necklace & Earrings' },
  { old: 'Necklace Set', new: 'Necklace Sets' },
  { old: 'Nose Pin', new: 'Nose Pins' },
  { old: 'Payal', new: 'Payals' },
  { old: 'Pendant', new: 'Pendants' },
  { old: 'Pendant Set', new: 'Pendant Sets' },
  { old: 'Tikka', new: 'Tikkas' },
  { old: 'Watch', new: 'Watches' }
];

async function main() {
  for (const rename of renames) {
    const category = await prisma.category.findFirst({
      where: { name: { equals: rename.old, mode: 'insensitive' } }
    });
    
    if (category) {
      await prisma.category.update({
        where: { id: category.id },
        data: { name: rename.new }
      });
      console.log(`Renamed ${rename.old} to ${rename.new}`);
    } else {
      console.log(`Category ${rename.old} not found`);
    }
  }

  // Handle "Ring" -> "Rings" merge
  const ring = await prisma.category.findFirst({
    where: { name: { equals: 'Ring', mode: 'insensitive' } }
  });
  
  const rings = await prisma.category.findFirst({
    where: { name: { equals: 'Rings', mode: 'insensitive' } }
  });

  if (ring && rings && ring.id !== rings.id) {
    // Update all products in "Ring" to use "Rings"
    await prisma.product.updateMany({
      where: { category_id: ring.id },
      data: { category_id: rings.id }
    });
    // Delete the "Ring" category
    await prisma.category.delete({
      where: { id: ring.id }
    });
    console.log(`Merged Ring into Rings`);
  } else if (ring && !rings) {
    await prisma.category.update({
      where: { id: ring.id },
      data: { name: 'Rings' }
    });
    console.log(`Renamed Ring to Rings`);
  } else {
    console.log(`Ring/Rings setup already correct or not found`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
