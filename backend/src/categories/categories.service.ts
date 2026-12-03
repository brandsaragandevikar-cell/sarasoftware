import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Status } from '@prisma/client';
import { CreateCategoryDto, CategoryRecommendationRuleDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateCategoryDto) {
    const slug = dto.slug || slugify(dto.name);
    const existing = await this.prisma.category.findUnique({
      where: { slug },
    });
    if (existing) {
      throw new ConflictException(`Category with slug '${slug}' already exists`);
    }

    const { recommendation_rule, ...rest } = dto;

    const category = await this.prisma.category.create({
      data: {
        ...rest,
        slug,
      },
    });

    if (recommendation_rule) {
      await this.updateRecommendationRule(category.id, recommendation_rule);
    }
    
    return category;
  }

  async updateRecommendationRule(categoryId: string, ruleData: CategoryRecommendationRuleDto) {
    const rule = await this.prisma.categoryRecommendationRule.upsert({
      where: { category_id: categoryId },
      update: {
        is_enabled: ruleData.is_enabled ?? true,
        max_products: ruleData.max_products ?? 8,
      },
      create: {
        category_id: categoryId,
        is_enabled: ruleData.is_enabled ?? true,
        max_products: ruleData.max_products ?? 8,
      },
    });

    await this.prisma.categoryRecommendationTarget.deleteMany({
      where: { rule_id: rule.id },
    });

    if (ruleData.targets && Array.isArray(ruleData.targets)) {
      let sort = 1;
      for (const targetId of ruleData.targets) {
        if (targetId === categoryId) continue;
        try {
          await this.prisma.categoryRecommendationTarget.create({
            data: {
              rule_id: rule.id,
              target_category_id: targetId,
              sort_order: sort++,
            },
          });
        } catch {}
      }
    }
  }

  async findAll(status?: Status) {
    return this.prisma.category.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { products: true },
        },
        recommendation_rule: {
          include: {
            targets: {
              orderBy: { sort_order: 'asc' },
              include: {
                target_category: true,
              },
            },
          },
        },
      },
    });
  }

  async findOne(id: string) {
    const category = await this.prisma.category.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category with ID ${id} not found`);
    }

    const rule = await this.prisma.categoryRecommendationRule.findUnique({
      where: { category_id: id },
      include: {
        targets: { orderBy: { sort_order: 'asc' } },
      },
    });

    return { ...category, recommendation_rule: rule };
  }

  async findBySlug(slug: string) {
    const category = await this.prisma.category.findUnique({
      where: { slug },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!category) {
      throw new NotFoundException(`Category with slug '${slug}' not found`);
    }

    return category;
  }

  async update(id: string, dto: UpdateCategoryDto) {
    await this.findOne(id);

    if (dto.slug) {
      const existing = await this.prisma.category.findFirst({
        where: { slug: dto.slug, NOT: { id } },
      });
      if (existing) {
        throw new ConflictException(`Category with slug '${dto.slug}' already exists`);
      }
    }

    const { recommendation_rule, ...categoryData } = dto;

    const updated = await this.prisma.category.update({
      where: { id },
      data: categoryData,
    });

    if (recommendation_rule !== undefined) {
      await this.updateRecommendationRule(id, recommendation_rule);
    }

    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    // Deactivate category
    return this.prisma.category.update({
      where: { id },
      data: { status: Status.INACTIVE },
    });
  }
}
