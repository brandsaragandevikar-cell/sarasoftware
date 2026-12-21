import { Injectable, NotFoundException, ConflictException, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { WebsiteRevalidator } from '../website/website-revalidator.service';
import { Status } from '@prisma/client';
import { CreateCollectionDto } from './dto/create-collection.dto';
import { UpdateCollectionDto } from './dto/update-collection.dto';
import { websiteProductWhereNow } from '../products/website-visibility';

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class CollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly websiteRevalidator?: WebsiteRevalidator,
  ) {}

  /** The website caches collections (menu, home page, Collections page); ask it to refresh. */
  private refreshWebsite() {
    void this.websiteRevalidator?.refresh(['collections']);
  }

  async create(dto: CreateCollectionDto) {
    const slug = dto.slug || slugify(dto.name);
    const existing = await this.prisma.collection.findUnique({
      where: { slug },
    });
    if (existing) {
      throw new ConflictException(`Collection with slug '${slug}' already exists`);
    }

    const created = await this.prisma.collection.create({
      data: {
        ...dto,
        slug,
      },
    });
    this.refreshWebsite();
    return created;
  }

  async findAll(status?: Status) {
    return this.prisma.collection.findMany({
      where: status ? { status } : undefined,
      orderBy: [{ sort_order: 'asc' }, { name: 'asc' }],
      include: {
        _count: {
          select: { products: true },
        },
      },
    });
  }

  /** Active collections for customers, with a product photo for collections without their own image. */
  async findAllPublic() {
    const [collections, covers] = await Promise.all([
      this.findAll(Status.ACTIVE),
      this.prisma.product.findMany({
        where: { ...(await websiteProductWhereNow(this.prisma)), collection_id: { not: null }, images: { some: {} } },
        distinct: ['collection_id'],
        orderBy: [{ collection_id: 'asc' }, { is_featured: 'desc' }, { created_at: 'desc' }],
        select: {
          collection_id: true,
          images: { orderBy: [{ is_primary: 'desc' }, { sort_order: 'asc' }], take: 1, select: { image_url: true } },
        },
      }),
    ]);
    const coverOf = new Map(covers.map((p) => [p.collection_id, p.images[0]?.image_url ?? null]));
    return collections.map((c) => ({ ...c, cover_image_url: coverOf.get(c.id) ?? null }));
  }

  async findOne(id: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { id },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!collection) {
      throw new NotFoundException(`Collection with ID ${id} not found`);
    }

    return collection;
  }

  async findBySlug(slug: string) {
    const collection = await this.prisma.collection.findUnique({
      where: { slug },
      include: {
        _count: {
          select: { products: true },
        },
      },
    });

    if (!collection) {
      throw new NotFoundException(`Collection with slug '${slug}' not found`);
    }

    return collection;
  }

  async update(id: string, dto: UpdateCollectionDto) {
    await this.findOne(id);

    if (dto.slug) {
      const existing = await this.prisma.collection.findFirst({
        where: { slug: dto.slug, NOT: { id } },
      });
      if (existing) {
        throw new ConflictException(`Collection with slug '${dto.slug}' already exists`);
      }
    }

    const updated = await this.prisma.collection.update({
      where: { id },
      data: dto,
    });
    this.refreshWebsite();
    return updated;
  }

  async remove(id: string) {
    await this.findOne(id);

    const removed = await this.prisma.collection.update({
      where: { id },
      data: { status: Status.INACTIVE },
    });
    this.refreshWebsite();
    return removed;
  }
}
