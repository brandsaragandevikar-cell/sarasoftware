import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const CATEGORY_COMBINATIONS: Record<string, string[]> = {
  'Rings': ['Earrings', 'Pendants', 'Bracelets', 'Bangles', 'Chains'],
  'Earrings': ['Rings', 'Pendants', 'Necklaces', 'Bangles', 'Bracelets'],
  'Necklaces': ['Earrings', 'Pendants', 'Bangles', 'Rings', 'Necklace Sets'],
  'Bangles': ['Rings', 'Earrings', 'Bracelets', 'Chains', 'Pendants'],
  'Bracelets': ['Rings', 'Bangles', 'Earrings', 'Chains', 'Pendants'],
  'Pendants': ['Earrings', 'Rings', 'Chains', 'Necklaces', 'Bracelets'],
  'Chains': ['Pendants', 'Rings', 'Earrings', 'Bracelets', 'Necklaces'],
  'Mangalsutras': ['Mangalsutra Pendants', 'Earrings', 'Bangles', 'Rings', 'Necklaces'],
  'Mangalsutra Pendants': ['Mangalsutras', 'Earrings', 'Rings', 'Chains', 'Bangles'],
  'Maang Tikka': ['Earrings', 'Necklaces', 'Bangles', 'Rings', 'Nose Pins'],
  'Nose Pins': ['Earrings', 'Rings', 'Bangles', 'Pendants', 'Maang Tikka'],
  'Payals': ['Rings', 'Bangles', 'Earrings', 'Bracelets', 'Nose Pins'],
  'Kadas': ['Bangles', 'Rings', 'Bracelets', 'Chains', 'Earrings'],
  'Chudi Bangles': ['Bangles', 'Kadas', 'Rings', 'Earrings', 'Bracelets'],
  'Bajubandh': ['Bangles', 'Earrings', 'Necklaces', 'Maang Tikka', 'Rings'],
  'Thushi': ['Necklaces', 'Earrings', 'Bangles', 'Rings', 'Pendants'],
  'Necklace Sets': ['Earrings', 'Necklaces', 'Pendants', 'Bangles', 'Rings'],
  'Pendant Sets': ['Earrings', 'Pendants', 'Chains', 'Rings', 'Necklaces'],
  'Mini Sets': ['Mini Set Earrings', 'Earrings', 'Pendants', 'Rings', 'Bangles'],
  'Mini Set Earrings': ['Mini Sets', 'Earrings', 'Pendants', 'Rings', 'Bangles'],
  '92.5 Silver Jodvi': ['Payals', 'Rings', 'Bangles', 'Bracelets', 'Earrings'],
  'Accessories': ['Watches', 'Frames', 'Brooches', 'Juda'],
  'Brooches': ['Accessories', 'Juda', 'Earrings', 'Pendants', 'Nose Pins'],
  'Juda': ['Maang Tikka', 'Earrings', 'Nose Pins', 'Brooches', 'Accessories'],
  'Nathnis': ['Nose Pins', 'Earrings', 'Maang Tikka', 'Rings', 'Pendants'],
  'Nazariyas': ['Lucky', 'Bracelets', 'Chains', 'Pendants', 'Rings'],
  'Lucky': ['Nazariyas', 'Pendants', 'Chains', 'Rings', 'Bracelets'],
  'Watches': ['Bracelets', 'Rings', 'Accessories', 'Chains', 'Bangles']
};

async function main() {
  console.log('Seeding recommendation rules...');
  const categories = await prisma.category.findMany();
  const categoryMap = new Map(categories.map(c => [c.name.toLowerCase(), c.id]));

  for (const [mainName, targets] of Object.entries(CATEGORY_COMBINATIONS)) {
    const mainId = categoryMap.get(mainName.toLowerCase());
    if (!mainId) {
      console.warn(`Category not found: ${mainName}`);
      continue;
    }

    // Upsert Rule
    const rule = await prisma.categoryRecommendationRule.upsert({
      where: { category_id: mainId },
      update: { is_enabled: true },
      create: {
        category_id: mainId,
        is_enabled: true,
        max_products: 8,
      }
    });

    // Delete existing targets for this rule
    await prisma.categoryRecommendationTarget.deleteMany({
      where: { rule_id: rule.id }
    });

    // Create new targets
    let sortOrder = 1;
    for (const targetName of targets) {
      const targetId = categoryMap.get(targetName.toLowerCase());
      if (!targetId) {
        console.warn(`Target category not found: ${targetName} for rule ${mainName}`);
        continue;
      }
      
      // Avoid duplicate targets and self-references
      if (targetId === mainId) continue;
      
      try {
        await prisma.categoryRecommendationTarget.create({
          data: {
            rule_id: rule.id,
            target_category_id: targetId,
            sort_order: sortOrder++
          }
        });
      } catch (e) {
        // Ignore unique constraint violations
      }
    }
  }

  console.log('Finished seeding recommendations.');
}

main().catch(console.error).finally(() => prisma.$disconnect());
