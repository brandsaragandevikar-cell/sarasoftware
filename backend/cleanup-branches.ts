import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  const allowedBranches = [
    'SARA Gandevikar Jewellers - Gold Section',
    'SARA Gandevikar Jewellers - Waghodia Road',
    'SARA GANDEVIKAR JEWELLERS - SILVER SECTION'
  ];

  // Find branches to delete
  const branchesToDelete = await prisma.branch.findMany({
    where: {
      name: {
        notIn: allowedBranches
      }
    }
  });

  for (const b of branchesToDelete) {
    // Delete product links first
    await prisma.productBranch.deleteMany({
      where: { branch_id: b.id }
    });
    // Delete branch
    await prisma.branch.delete({
      where: { id: b.id }
    });
    console.log(`Deleted branch: ${b.name}`);
  }

  // Update existing products that might have been linked to deleted branches to link to silver section or gold section
  // Actually, we can just run the seed-mock.ts script again to re-link products to the silver section!
  console.log("Cleanup complete.");
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
