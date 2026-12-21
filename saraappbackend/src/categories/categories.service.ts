import { Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma, Status } from '@prisma/client';
import { attributeSchema } from '../search/product-facts.util';
import { CreateCategoryDto, CategoryRecommendationRuleDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';
import { websiteProductWhereNow } from '../products/website-visibility';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const PRODUCT_COVER_SELECT = {
  category_id: true,
  images: { orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }], take: 1, select: { image_url: true } },
} satisfies Prisma.ProductSelect;

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Sub-categories are one level deep: a parent must exist, must itself be top-level,
   * and a category that already has sub-categories cannot be moved under another one.
   */
  private async assertValidParent(categoryId: string | null, parentId: string | null | undefined) {
    if (!parentId) return;
    if (categoryId && parentId === categoryId) {
      throw new BadRequestException('A category cannot be its own parent');
    }
    const parent = await this.prisma.category.findUnique({ where: { id: parentId } });
    if (!parent) throw new BadRequestException('Parent category not found');
    if (parent.parent_id) {
      throw new BadRequestException(`'${parent.name}' is already a sub-category; choose a top-level category as parent`);
    }
    if (categoryId) {
      const children = await this.prisma.category.count({ where: { parent_id: categoryId } });
      if (children > 0) {
        throw new BadRequestException('This category has sub-categories, so it cannot become a sub-category itself');
      }
    }
  }

  /** The filter attributes to store; undefined leaves them unchanged. */
  private schemaData(schema: CreateCategoryDto['attribute_schema']): { attribute_schema?: Prisma.InputJsonValue } {
    if (schema === undefined) return {};
    const clean = attributeSchema(schema);
    if (clean.length !== schema.length) throw new BadRequestException('Each filter attribute needs its own key and a label');
    return { attribute_schema: clean as unknown as Prisma.InputJsonValue };
  }

  async create(dto: CreateCategoryDto) {
    const slug = dto.slug || slugify(dto.name);
    const existing = await this.prisma.category.findUnique({
      where: { slug },
    });
    if (existing) {
      throw new ConflictException(`Category with slug '${slug}' already exists`);
    }

    await this.assertValidParent(null, dto.parent_id);
    const { recommendation_rule, attribute_schema, ...rest } = dto;

    const category = await this.prisma.category.create({
      data: {
        ...rest,
        slug,
        ...this.schemaData(attribute_schema),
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

  /**
   * Active categories for customers. Adds how many products a customer can really see
   * (`visible_product_count`, used to hide empty categories from the menu) and a product photo
   * (`cover_image_url`) for categories without their own image.
   */
  async findAllPublic() {
    const categories = await this.findAll(Status.ACTIVE);
    const visible = await websiteProductWhereNow(this.prisma);
    const [counts, covers] = await Promise.all([
      this.prisma.product.groupBy({ by: ['category_id'], where: visible, _count: { _all: true } }),
      this.prisma.product.findMany({
        where: { ...visible, category_id: { not: null }, images: { some: {} } },
        distinct: ['category_id'],
        orderBy: [{ category_id: 'asc' }, { is_featured: 'desc' }, { created_at: 'desc' }],
        select: PRODUCT_COVER_SELECT,
      }),
    ]);
    const countOf = new Map(counts.map((c) => [c.category_id, c._count._all]));
    const coverOf = new Map(covers.map((p) => [p.category_id, p.images[0]?.image_url ?? null]));
    return categories.map((c) => ({
      ...c,
      visible_product_count: countOf.get(c.id) ?? 0,
      cover_image_url: coverOf.get(c.id) ?? null,
    }));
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

    if (dto.parent_id !== undefined) await this.assertValidParent(id, dto.parent_id);
    const { recommendation_rule, attribute_schema, ...categoryData } = dto;

    const updated = await this.prisma.category.update({
      where: { id },
      data: { ...categoryData, ...this.schemaData(attribute_schema) },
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
