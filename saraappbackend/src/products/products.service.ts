import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { StockLedgerService } from '../stock-ledger/stock-ledger.service';
import { ImageStorageService } from '../storage/image-storage.service';
import { optimizeProductImage } from '../storage/product-image.util';
import { imageFromAddress } from '../storage/remote-image.util';
import { ComponentType, PieceStatus, Prisma, SoldOutDisplay, Status } from '@prisma/client';
import { CreateProductDto, ProductTagDetailsDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductQueryDto, ProductSortOrder } from './dto/product-query.dto';
import { productFacts, type ProductForFacts } from '../search/product-facts.util';
import { ERP_VALUE, TAG_COLUMNS, type TagDetails } from './item-row';
import { websiteProductWhereNow } from './website-visibility';

const PIECE_CATALOG_SUMMARY_SELECT = {
  id: true,
  piece_code: true,
  barcode: true,
  item_name: true,
  product_id: true,
  material: true,
  purity: true,
  gross_weight_gm: true,
  net_gold_weight_gm: true,
  actual_gross_weight_gm: true,
  actual_net_weight_gm: true,
  actual_stone_weight_gm: true,
  stone_weight_gm: true,
  diamond_weight_ct: true,
  huid: true,
  current_status: true,
  current_branch_id: true,
  current_department_id: true,
  is_catalog_ready: true,
  catalog_ready_at: true,
  is_blocked_for_dispatch: true,
  purchase_inward_id: true,
  purchase_inward_line_id: true,
  design_code: true,
} as const;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Details saved by hand are no longer part of a Price Setup run, so undoing that run must not remove them.
 */
function componentMetadata(metadata: unknown): Prisma.InputJsonValue | undefined {
  const value = metadata as { source?: string } | null | undefined;
  return value && value.source !== 'PRICE_SETUP' ? (value as Prisma.InputJsonValue) : undefined;
}

/** Product metadata with the typed tag details added. A detail that is not sent stays; an empty one is removed. */
export function withTagDetails(current: unknown, details: ProductTagDetailsDto): Prisma.InputJsonObject {
  const metadata = { ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}) } as Record<string, Prisma.InputJsonValue>;
  for (const [key, column] of Object.entries(TAG_COLUMNS) as Array<[keyof TagDetails, string]>) {
    const value = details[key];
    if (value === undefined) continue;
    // Emptied here: kept empty, or the value of the first ERP import would come back
    const erp = ERP_VALUE[key];
    if (value.trim() || (erp && erp in metadata)) metadata[column] = value.trim();
    else delete metadata[column];
  }
  return metadata;
}

@Injectable()
export class ProductsService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService,
    private readonly imageStorage: ImageStorageService,
    @Optional() private readonly stockLedger?: StockLedgerService,
  ) {}

  private normalizeRecommendationIds(productId: string, ids?: string[]): string[] {
    if (!Array.isArray(ids)) return [];
    return Array.from(
      new Set(ids.map((v) => v.trim()).filter((v) => Boolean(v) && v !== productId)),
    );
  }

  private async syncProductRecommendations(productId: string, recommendedProductIds?: string[]) {
    if (recommendedProductIds === undefined) return;
    const recDelegate = (this.prisma as unknown as {
      productRecommendation?: {
        deleteMany?: (args: unknown) => Promise<unknown>;
        create?: (args: unknown) => Promise<unknown>;
      };
    }).productRecommendation;
    if (!recDelegate || typeof recDelegate.deleteMany !== 'function') return;

    const cleanIds = this.normalizeRecommendationIds(productId, recommendedProductIds);
    await recDelegate.deleteMany({ where: { product_id: productId } });
    for (let idx = 0; idx < cleanIds.length; idx++) {
      await recDelegate.create?.({
        data: {
          product_id: productId,
          recommended_product_id: cleanIds[idx],
          sort_order: idx,
        },
      });
    }
  }

  async create(dto: CreateProductDto) {
    // Check for SKU conflict
    const existingSku = await this.prisma.product.findUnique({
      where: { sku: dto.sku },
    });
    if (existingSku) {
      throw new ConflictException(`Product with SKU '${dto.sku}' already exists`);
    }

    await this.pricingEngine.assertRatesSet((dto.components ?? []).filter((c) => c.component_type === ComponentType.METAL));

    const slug = dto.slug || slugify(dto.name);
    const existingSlug = await this.prisma.product.findUnique({
      where: { slug },
    });
    const finalSlug = existingSlug ? `${slug}-${Date.now().toString().slice(-4)}` : slug;

    const { recommended_product_ids } = dto;
    const created = await this.prisma.product.create({
      data: this.newProductData(dto, finalSlug),
      include: {
        components: true,
        images: true,
        category: true,
        collection: true,
      },
    });

    if (recommended_product_ids?.length) {
      await this.syncProductRecommendations(created.id, recommended_product_ids);
    }

    if (typeof this.pricingEngine.invalidateCache === 'function') {
      this.pricingEngine.invalidateCache();
    }

    return created;
  }

  private newProductData(dto: CreateProductDto, slug: string) {
    const { components, images, branch_ids, recommended_product_ids: _recommended, tag_details, ...productData } = dto;
    return {
      ...productData,
      slug,
      ...(tag_details ? { metadata: withTagDetails(null, tag_details) } : {}),
      components: components?.length
        ? {
            create: components.map((comp) => ({
              component_type: comp.component_type,
              material: comp.material,
              purity: comp.purity,
              weight: comp.weight,
              weight_unit: comp.weight_unit,
              rate_source: comp.rate_source,
              fixed_charge: comp.fixed_charge ?? 0,
              percentage_charge: comp.percentage_charge ?? 0,
              per_gram_charge: comp.per_gram_charge ?? null,
              labour_amount: comp.labour_amount ?? null,
              labour_type: comp.labour_type ?? null,
              metadata: componentMetadata(comp.metadata),
            })),
          }
        : undefined,
      images: images?.length
        ? {
            create: images.map((img) => ({
              image_url: img.image_url,
              thumbnail_url: img.thumbnail_url,
              alt_text: img.alt_text,
              sort_order: img.sort_order ?? 0,
              is_primary: img.is_primary ?? false,
            })),
          }
        : undefined,
      branches: branch_ids?.length
        ? {
            create: branch_ids.map((id) => ({
              branch_id: id,
              stock_quantity: 1, // Default stock logic
            })),
          }
        : undefined,
    };
  }

  /**
   * Saves a whole entry table. Every row is checked first; with any mistake nothing is saved
   * and the answer says what is wrong in which row (counted from 0).
   */
  async createMany(dtos: CreateProductDto[]) {
    const products = dtos.map((d) => ({ ...d, sku: d.sku.trim(), name: d.name.trim().replace(/\s+/g, ' ') }));
    const rows: Array<{ index: number; message: string }> = [];
    const fail = (index: number, message: string) => rows.push({ index, message });

    // Hidden (deleted) products still own their SKU. Small and capital letters count as the same tag number.
    const existing = await this.prisma.product.findMany({
      where: { OR: products.map((d) => ({ sku: { equals: d.sku.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const } })) },
      select: { sku: true, is_deleted: true },
    });
    const taken = new Map(existing.map((e) => [e.sku.toUpperCase(), e]));
    const firstRowOf = new Map<string, number>();
    for (const [index, d] of products.entries()) {
      const key = d.sku.toUpperCase();
      const earlier = firstRowOf.get(key);
      const old = taken.get(key);
      if (!key) fail(index, 'Tag No / SKU is missing');
      else if (earlier !== undefined) fail(index, `Tag No '${d.sku}' is also in row ${earlier + 1}`);
      else if (old) fail(index, `Tag No '${d.sku}' already exists${old.is_deleted ? ' (deleted product)' : ''}`);
      if (key && earlier === undefined) firstRowOf.set(key, index);
      if (!d.name) fail(index, 'Name is missing');
      if (d.gross_weight !== undefined && d.net_weight !== undefined && d.net_weight > d.gross_weight) {
        fail(index, 'Net weight is more than the gross weight');
      }
      try {
        await this.pricingEngine.assertRatesSet((d.components ?? []).filter((c) => c.component_type === ComponentType.METAL));
      } catch (error) {
        if (!(error instanceof BadRequestException)) throw error;
        fail(index, error.message);
      }
    }
    if (rows.length) {
      rows.sort((a, b) => a.index - b.index);
      throw new BadRequestException({
        message: `Nothing was saved. ${rows.map((r) => `Row ${r.index + 1}: ${r.message}`).join('. ')}`,
        rows,
      });
    }

    // Many tags share one name ("CHAIN-18CT DELICA"), so the tag number is added when a web address is taken
    const wanted = products.map((d) => slugify(d.slug || d.name) || slugify(d.sku));
    const withSku = products.map((d, i) => [wanted[i], slugify(d.sku)].filter(Boolean).join('-'));
    const used = new Set(
      (await this.prisma.product.findMany({ where: { slug: { in: [...wanted, ...withSku] } }, select: { slug: true } })).map((p) => p.slug),
    );
    const slugs = products.map((_, i) => {
      let slug = wanted[i];
      for (let n = 1; !slug || used.has(slug); n++) slug = n === 1 ? withSku[i] : `${withSku[i] || 'product'}-${n}`;
      used.add(slug);
      return slug;
    });

    const created = await this.prisma
      .$transaction(
        async (tx) => {
          const saved: Array<{ id: string; sku: string; name: string }> = [];
          for (const [i, d] of products.entries()) {
            saved.push(await tx.product.create({ data: this.newProductData(d, slugs[i]), select: { id: true, sku: true, name: true } }));
          }
          return saved;
        },
        { maxWait: 10_000, timeout: 60_000 },
      )
      .catch((error: unknown) => {
        // Someone saved the same tag number between the check and the save
        if ((error as { code?: string })?.code === 'P2002') {
          throw new ConflictException('Nothing was saved: one of these products was just added by someone else. Please press Save again.');
        }
        throw error;
      });

    for (const [i, d] of products.entries()) {
      if (d.recommended_product_ids?.length) await this.syncProductRecommendations(created[i].id, d.recommended_product_ids);
    }
    if (typeof this.pricingEngine.invalidateCache === 'function') this.pricingEngine.invalidateCache();
    return { count: created.length, products: created };
  }

  async findAll(query?: ProductQueryDto, options?: { publicOnly?: boolean }) {
    const page = query?.page && query.page > 0 ? Number(query.page) : 1;
    const limit = query?.limit && query.limit > 0 ? Number(query.limit) : 20;
    const skip = (page - 1) * limit;

    const conditions: Prisma.ProductWhereInput[] = [
      { is_deleted: false },
    ];

    if (options?.publicOnly) {
      conditions.push(await websiteProductWhereNow(this.prisma));
    } else if (query?.status) {
      conditions.push({ status: query.status });
    }

    if (query?.search) {
      conditions.push({
        OR: [
          { name: { contains: query.search, mode: 'insensitive' } },
          { sku: { contains: query.search, mode: 'insensitive' } },
          { description: { contains: query.search, mode: 'insensitive' } },
        ],
      });
    }

    if (query?.category_id) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.category_id);
      if (isUuid) {
        conditions.push({ category_id: query.category_id });
      } else {
        const rawCat = query.category_id.trim();
        const singularCat = rawCat.replace(/s$/i, '');
        const manglaVariant = rawCat.toLowerCase().includes('mangal')
          ? 'Manglasutra'
          : singularCat;
        conditions.push({
          OR: [
            {
              category: {
                OR: [
                  { slug: { equals: rawCat, mode: 'insensitive' } },
                  { slug: { equals: singularCat, mode: 'insensitive' } },
                  { name: { contains: rawCat, mode: 'insensitive' } },
                  { name: { contains: singularCat, mode: 'insensitive' } },
                  { name: { contains: manglaVariant, mode: 'insensitive' } },
                ],
              },
            },
            {
              collection: {
                OR: [
                  { slug: { contains: rawCat, mode: 'insensitive' } },
                  { name: { contains: rawCat, mode: 'insensitive' } },
                  { slug: { contains: singularCat, mode: 'insensitive' } },
                ],
              },
            },
          ],
        });
      }
    }

    if (query?.collection_id) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.collection_id);
      if (isUuid) {
        conditions.push({ collection_id: query.collection_id });
      } else {
        const rawCol = query.collection_id.trim();
        conditions.push({
          collection: {
            OR: [
              { slug: { contains: rawCol, mode: 'insensitive' } },
              { name: { contains: rawCol, mode: 'insensitive' } },
            ],
          },
        });
      }
    }

    if (query?.metal || query?.purity) {
      conditions.push({
        components: {
          some: {
            ...(query.metal && { material: query.metal }),
            ...(query.purity && { purity: query.purity }),
          },
        },
      });
    }

    const where: Prisma.ProductWhereInput = {
      AND: conditions,
    };

    // Determine sorting
    const sortByLivePrice =
      query?.sort === ProductSortOrder.PRICE_ASC || query?.sort === ProductSortOrder.PRICE_DESC;
    let orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ created_at: 'desc' }];
    if (query?.sort === ProductSortOrder.FEATURED) {
      orderBy = [{ is_featured: 'desc' }, { created_at: 'desc' }];
    } else if (query?.sort === ProductSortOrder.NAME_ASC) {
      orderBy = [{ name: 'asc' }];
    }
    // Products of one import can have the same time. Without a fixed place, one page repeats some and another misses them
    orderBy.push({ id: 'asc' });

    const canEnrichPricing = typeof this.pricingEngine.enrichProductsWithPricing === 'function';

    if (sortByLivePrice && canEnrichPricing) {
      const allMatching = await this.prisma.product.findMany({
        where,
        orderBy,
        include: {
          category: true,
          collection: true,
          images: {
            orderBy: { sort_order: 'asc' },
          },
          components: true,
          jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
        },
      });
      const enrichedAll = await this.pricingEngine.enrichProductsWithPricing(
        allMatching,
        query?.branch_id,
      );
      enrichedAll.sort((a, b) =>
        query?.sort === ProductSortOrder.PRICE_ASC ? a.price - b.price : b.price - a.price,
      );
      return {
        data: enrichedAll.slice(skip, skip + limit),
        meta: {
          total: enrichedAll.length,
          page,
          limit,
          totalPages: Math.ceil(enrichedAll.length / limit) || 1,
        },
      };
    }

    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          category: true,
          collection: true,
          images: {
            orderBy: { sort_order: 'asc' },
          },
          components: true,
          jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
        },
      }),
    ]);

    const enrichedItems = canEnrichPricing
      ? await this.pricingEngine.enrichProductsWithPricing(items, query?.branch_id)
      : items;

    return {
      data: enrichedItems,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  async findOne(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id, is_deleted: false },
      include: {
        category: true,
        collection: true,
        components: true,
        images: {
          orderBy: { sort_order: 'asc' },
        },
        branches: {
          include: { branch: true },
        },
        jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
        recommendations: {
          orderBy: { sort_order: 'asc' },
          include: {
            recommended_product: {
              select: {
                id: true,
                sku: true,
                name: true,
                slug: true,
                status: true,
                images: { orderBy: { sort_order: 'asc' }, take: 1 },
              },
            },
          },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    if (typeof this.pricingEngine.enrichProductsWithPricing === 'function') {
      const [enriched] = await this.pricingEngine.enrichProductsWithPricing([product]);
      return enriched;
    }

    return product;
  }

  async findByIdOrSlug(idOrSlug: string, options?: { publicOnly?: boolean }) {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

    const product = await this.prisma.product.findFirst({
      where: {
        OR: isUuid ? [{ id: idOrSlug }, { slug: idOrSlug }] : [{ slug: idOrSlug }],
        is_deleted: false,
        ...(options?.publicOnly ? { AND: [await websiteProductWhereNow(this.prisma)] } : {}),
      },
      include: {
        category: true,
        collection: true,
        components: true,
        images: {
          orderBy: { sort_order: 'asc' },
        },
        branches: {
          include: { branch: true },
        },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product '${idOrSlug}' not found`);
    }

    if (typeof this.pricingEngine.enrichProductsWithPricing === 'function') {
      const [enriched] = await this.pricingEngine.enrichProductsWithPricing([product]);
      return enriched;
    }

    return product;
  }

  async update(
    id: string,
    dto: UpdateProductDto,
    actor?: { userId: string; role: string },
  ) {
    const current = await this.findOne(id);
    await this.pricingEngine.assertRatesSet((dto.components ?? []).filter((c) => c.component_type === ComponentType.METAL));

    const {
      components,
      images,
      branch_ids,
      recommended_product_ids,
      publish_for_dispatch,
      apply_to_sibling_pieces,
      tag_details,
      ...productData
    } = dto;

    const updated = await this.prisma.product.update({
      where: { id },
      data: {
        ...productData,
        ...(tag_details ? { metadata: withTagDetails(current.metadata, tag_details) } : {}),
        ...(publish_for_dispatch ? { status: Status.ACTIVE } : {}),
        ...(components && {
          components: {
            deleteMany: {},
            create: components.map((comp) => ({
              component_type: comp.component_type,
              material: comp.material,
              purity: comp.purity,
              weight: comp.weight,
              weight_unit: comp.weight_unit,
              rate_source: comp.rate_source,
              fixed_charge: comp.fixed_charge ?? 0,
              percentage_charge: comp.percentage_charge ?? 0,
              per_gram_charge: comp.per_gram_charge ?? null,
              labour_amount: comp.labour_amount ?? null,
              labour_type: comp.labour_type ?? null,
              metadata: componentMetadata(comp.metadata),
            })),
          },
        }),
        ...(images && {
          images: {
            deleteMany: {},
            create: images.map((img) => ({
              image_url: img.image_url,
              thumbnail_url: img.thumbnail_url,
              alt_text: img.alt_text,
              sort_order: img.sort_order ?? 0,
              is_primary: img.is_primary ?? false,
            })),
          },
        }),
        ...(branch_ids !== undefined && {
          branches: {
            deleteMany: {},
            create: branch_ids.map((bid) => ({
              branch_id: bid,
              stock_quantity: 1,
            })),
          },
        }),
      },
      include: {
        components: true,
        images: true,
        category: true,
        collection: true,
        branches: {
          include: { branch: true },
        },
        jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
      },
    });

    if (recommended_product_ids !== undefined) {
      await this.syncProductRecommendations(id, recommended_product_ids);
    }

    if (publish_for_dispatch) {
      const published = await this.publishForDispatch(
        id,
        actor ?? { userId: 'system', role: 'PRODUCT_MANAGER' },
        { applyToSiblingPieces: Boolean(apply_to_sibling_pieces) },
      );
      return published.data;
    }

    if (typeof this.pricingEngine.invalidateCache === 'function') {
      this.pricingEngine.invalidateCache();
    }

    if (typeof this.pricingEngine.enrichProductsWithPricing === 'function') {
      const [enriched] = await this.pricingEngine.enrichProductsWithPricing([updated]);
      return enriched;
    }

    return updated;
  }

  /**
   * Lists barcode-tagged pieces and their draft/published catalog products for Product Manager enrichment.
   * Deliberately omits purchase_cost so Product Manager never views supplier costs.
   */
  async getCatalogEnrichmentQueue(filter: 'PENDING' | 'READY' | 'ALL' = 'PENDING') {
    const pieceDelegate = (this.prisma as unknown as {
      jewelleryPiece?: {
        findMany?: (args: unknown) => Promise<Array<Record<string, unknown>>>;
      };
    }).jewelleryPiece;

    if (!pieceDelegate || typeof pieceDelegate.findMany !== 'function') {
      return { success: true, data: [] };
    }

    const where: Prisma.JewelleryPieceWhereInput = {
      barcode: { not: null },
      current_status: { in: [PieceStatus.MAIN_BARCODE, PieceStatus.DISCREPANCY_HOLD] },
      ...(filter === 'PENDING'
        ? { is_catalog_ready: false }
        : filter === 'READY'
          ? { is_catalog_ready: true }
          : {}),
    };

    const pieces = await this.prisma.jewelleryPiece.findMany({
      where,
      orderBy: [{ barcode_tagged_at: 'desc' }, { created_at: 'desc' }],
      select: {
        ...PIECE_CATALOG_SUMMARY_SELECT,
        barcode_tagged_at: true,
        purchase_inward: { select: { id: true, voucher_number: true } },
        product: {
          include: {
            category: true,
            collection: true,
            images: { orderBy: { sort_order: 'asc' } },
            components: true,
            recommendations: {
              orderBy: { sort_order: 'asc' },
              include: {
                recommended_product: {
                  select: { id: true, sku: true, name: true },
                },
              },
            },
          },
        },
      },
    });

    const linkedProducts = pieces
      .map((p) => p.product)
      .filter((prod): prod is NonNullable<typeof prod> => Boolean(prod));
    const enrichedProducts =
      linkedProducts.length > 0 && typeof this.pricingEngine.enrichProductsWithPricing === 'function'
        ? await this.pricingEngine.enrichProductsWithPricing(linkedProducts)
        : linkedProducts;
    const priceByProductId = new Map(enrichedProducts.map((p) => [p.id, p]));

    const rows = pieces.map((piece) => {
      const enrichedProd = piece.product ? priceByProductId.get(piece.product.id) ?? piece.product : null;
      const imagesCount = piece.product?.images?.length ?? 0;
      const recsCount = piece.product?.recommendations?.length ?? 0;
      return {
        pieceId: piece.id,
        pieceCode: piece.piece_code,
        barcode: piece.barcode,
        itemName: piece.product?.name ?? piece.item_name,
        material: piece.material,
        purity: piece.purity,
        huid: piece.huid,
        grossWeightGm: piece.actual_gross_weight_gm ?? piece.gross_weight_gm,
        netWeightGm: piece.actual_net_weight_gm ?? piece.net_gold_weight_gm,
        stoneWeightGm: piece.actual_stone_weight_gm ?? piece.stone_weight_gm,
        diamondWeightCt: piece.diamond_weight_ct,
        purchaseVoucherNumber: piece.purchase_inward?.voucher_number ?? null,
        purchaseInwardLineId: piece.purchase_inward_line_id,
        designCode: piece.design_code,
        currentStatus: piece.current_status,
        isBlockedForDispatch: piece.is_blocked_for_dispatch,
        isCatalogReady: piece.is_catalog_ready,
        catalogReadyAt: piece.catalog_ready_at,
        barcodeTaggedAt: piece.barcode_tagged_at,
        productId: piece.product_id,
        product: enrichedProd,
        livePrice: (enrichedProd as { price?: number } | null)?.price ?? 0,
        priceBreakup: (enrichedProd as { price_breakup?: unknown } | null)?.price_breakup ?? null,
        checklist: {
          hasCategory: Boolean(piece.product?.category_id),
          hasCollection: Boolean(piece.product?.collection_id),
          hasImages: imagesCount > 0,
          hasRecommendations: recsCount > 0,
        },
      };
    });

    return { success: true, data: rows };
  }

  /**
   * Publishes a catalog product as ACTIVE and marks its linked barcoded piece(s) ready for Barcode Outward.
   */
  async publishForDispatch(
    productId: string,
    actor: { userId: string; role: string },
    options?: { applyToSiblingPieces?: boolean },
  ) {
    const product = await this.prisma.product.findUnique({
      where: { id: productId, is_deleted: false },
      include: {
        category: true,
        collection: true,
        images: { orderBy: { sort_order: 'asc' } },
        components: true,
        recommendations: { orderBy: { sort_order: 'asc' } },
        jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
      },
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${productId} not found`);
    }
    if (!product.category_id) {
      throw new BadRequestException(
        'Assign a Category before publishing this product for Barcode Outward dispatch.',
      );
    }

    const now = new Date();
    const publishedProduct = await this.prisma.$transaction(async (tx) => {
      const updatedProd = await tx.product.update({
        where: { id: product.id },
        data: { status: Status.ACTIVE },
        include: {
          category: true,
          collection: true,
          components: true,
          images: { orderBy: { sort_order: 'asc' } },
          branches: { include: { branch: true } },
          jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
          recommendations: {
            orderBy: { sort_order: 'asc' },
            include: {
              recommended_product: {
                select: { id: true, sku: true, name: true, slug: true, status: true },
              },
            },
          },
        },
      });

      const eligiblePieces = (product.jewelleryPieces || []).filter(
        (p) =>
          p.current_status === PieceStatus.MAIN_BARCODE ||
          p.current_status === PieceStatus.DISCREPANCY_HOLD,
      );

      for (const piece of eligiblePieces) {
        await tx.jewelleryPiece.update({
          where: { id: piece.id },
          data: {
            is_catalog_ready: true,
            catalog_ready_at: now,
            catalog_ready_by_id: actor.userId,
            category_id: product.category_id,
          },
        });

        if (this.stockLedger) {
          await this.stockLedger.recordEntry(tx, {
            pieceId: piece.id,
            fromStatus: piece.current_status,
            toStatus: piece.current_status,
            fromBranchId: piece.current_branch_id,
            toBranchId: piece.current_branch_id,
            fromDepartmentId: piece.current_department_id,
            toDepartmentId: piece.current_department_id,
            voucherType: 'CATALOG_ENRICHMENT_PUBLISHED',
            voucherId: product.id,
            voucherNumber: product.sku,
            performedById: actor.userId,
            notes: `Catalog enriched & published (${product.category?.name || product.category_id})`,
          });
        }
      }

      if (options?.applyToSiblingPieces) {
        const lineIds = Array.from(
          new Set(eligiblePieces.map((p) => p.purchase_inward_line_id).filter(Boolean)),
        );
        if (lineIds.length > 0) {
          const siblingPieces = await tx.jewelleryPiece.findMany({
            where: {
              purchase_inward_line_id: { in: lineIds },
              is_catalog_ready: false,
              barcode: { not: null },
              current_status: { in: [PieceStatus.MAIN_BARCODE, PieceStatus.DISCREPANCY_HOLD] },
              product_id: { not: product.id },
            },
            select: PIECE_CATALOG_SUMMARY_SELECT,
          });

          const makingComp = product.components.find((c) => c.component_type === ComponentType.MAKING);
          const stoneComp = product.components.find((c) => c.component_type === ComponentType.STONE);

          for (const sib of siblingPieces) {
            if (!sib.product_id) continue;
            const sibProduct = await tx.product.findUnique({
              where: { id: sib.product_id },
              include: { components: true },
            });
            if (!sibProduct) continue;

            const sibMetalWeight = sib.actual_net_weight_gm ?? sib.net_gold_weight_gm;
            await tx.product.update({
              where: { id: sibProduct.id },
              data: {
                category_id: product.category_id,
                collection_id: product.collection_id,
                description: product.description,
                short_description: product.short_description,
                status: Status.ACTIVE,
                images: {
                  deleteMany: {},
                  create: product.images.map((img) => ({
                    image_url: img.image_url,
                    thumbnail_url: img.thumbnail_url,
                    alt_text: img.alt_text,
                    sort_order: img.sort_order,
                    is_primary: img.is_primary,
                  })),
                },
                components: {
                  deleteMany: {},
                  create: [
                    {
                      component_type: ComponentType.METAL,
                      material: sib.material,
                      purity: sib.purity,
                      weight: sibMetalWeight,
                      weight_unit: 'GM',
                      rate_source: `${sib.material}_${sib.purity}`,
                      fixed_charge: 0,
                      percentage_charge: 0,
                    },
                    ...(sib.diamond_weight_ct > 0
                      ? [
                          {
                            component_type: ComponentType.DIAMOND,
                            material: 'DIAMOND',
                            weight: sib.diamond_weight_ct,
                            weight_unit: 'CT',
                            rate_source: 'DIAMOND',
                            fixed_charge: 0,
                            percentage_charge: 0,
                          },
                        ]
                      : []),
                    ...(stoneComp
                      ? [
                          {
                            component_type: ComponentType.STONE,
                            material: 'STONE',
                            weight: sib.actual_stone_weight_gm ?? sib.stone_weight_gm,
                            weight_unit: 'GM',
                            fixed_charge: stoneComp.fixed_charge ?? 0,
                            percentage_charge: 0,
                          },
                        ]
                      : []),
                    // Without its own making charge, the product follows the pricing rules
                    ...(makingComp
                      ? [
                          {
                            component_type: ComponentType.MAKING,
                            material: sib.material,
                            purity: sib.purity,
                            weight: sibMetalWeight,
                            weight_unit: 'GM',
                            fixed_charge: makingComp.fixed_charge ?? 0,
                            percentage_charge: makingComp.percentage_charge ?? 0,
                            per_gram_charge: makingComp.per_gram_charge ?? null,
                          },
                        ]
                      : []),
                  ],
                },
                ...(product.recommendations.length > 0
                  ? {
                      recommendations: {
                        deleteMany: {},
                        create: product.recommendations
                          .filter((r) => r.recommended_product_id !== sibProduct.id)
                          .map((r) => ({
                            recommended_product_id: r.recommended_product_id,
                            sort_order: r.sort_order,
                          })),
                      },
                    }
                  : {}),
              },
            });

            await tx.jewelleryPiece.update({
              where: { id: sib.id },
              data: {
                is_catalog_ready: true,
                catalog_ready_at: now,
                catalog_ready_by_id: actor.userId,
                category_id: product.category_id,
              },
            });
          }
        }
      }

      if (actor.userId && actor.userId !== 'system') {
        await tx.auditLog.create({
          data: {
            user_id: actor.userId,
            action: 'CATALOG_PRODUCT_PUBLISHED',
            record_type: 'Product',
            record_id: product.id,
            new_values: {
              sku: product.sku,
              categoryId: product.category_id,
              collectionId: product.collection_id,
              piecesApproved: eligiblePieces.length,
            },
          },
        });
      }

      return updatedProd;
    });

    if (typeof this.pricingEngine.invalidateCache === 'function') {
      this.pricingEngine.invalidateCache();
    }

    const finalProduct =
      typeof this.pricingEngine.enrichProductsWithPricing === 'function'
        ? (await this.pricingEngine.enrichProductsWithPricing([publishedProduct]))[0]
        : publishedProduct;

    return {
      success: true,
      message: `Catalog product '${product.name}' published and approved for Barcode Outward dispatch`,
      data: finalProduct,
    };
  }

  async remove(id: string) {
    await this.findOne(id);

    const removed = await this.prisma.$transaction([
      this.prisma.productComponent.deleteMany({ where: { product_id: id } }),
      this.prisma.productImage.deleteMany({ where: { product_id: id } }),
      this.prisma.productBranch.deleteMany({ where: { product_id: id } }),
      this.prisma.product.delete({ where: { id } }),
    ]);

    if (typeof this.pricingEngine.invalidateCache === 'function') {
      this.pricingEngine.invalidateCache();
    }

    return removed;
  }

  /** Deletes all of them, or none when something goes wrong. Their price rows, photos and stock go with them (ON DELETE CASCADE). */
  async removeMany(ids: string[]) {
    const { count } = await this.prisma.product.deleteMany({ where: { id: { in: ids } } });
    this.pricingEngine.invalidateCache?.();
    return { deleted: count };
  }

  async getPriceBreakup(idOrSlug: string, options?: { publicOnly?: boolean }) {
    const product = await this.findByIdOrSlug(idOrSlug, options);
    return this.pricingEngine.calculatePriceBreakup(product.id);
  }

  async getBranchAvailability(id: string) {
    await this.findOne(id);
    return this.prisma.productBranch.findMany({
      where: { product_id: id },
      include: { branch: true },
    });
  }

  async setBranchAvailability(
    productId: string,
    branchId: string,
    stockQuantity: number,
    status: Status = Status.ACTIVE,
  ) {
    await this.findOne(productId);

    return this.prisma.productBranch.upsert({
      where: {
        product_id_branch_id: {
          product_id: productId,
          branch_id: branchId,
        },
      },
      update: {
        stock_quantity: stockQuantity,
        availability_status: status,
      },
      create: {
        product_id: productId,
        branch_id: branchId,
        stock_quantity: stockQuantity,
        availability_status: status,
      },
      include: { branch: true },
    });
  }

  async uploadImage(file: Express.Multer.File): Promise<{ url: string }> {
    const image = await optimizeProductImage(file.originalname, file.buffer);
    return { url: await this.imageStorage.save('products', file.originalname, image.data, image.extension) };
  }

  async imageFromUrl(address: string): Promise<{ url: string }> {
    const image = await imageFromAddress(address);
    return { url: await this.imageStorage.save('products', image.name, image.data, image.extension) };
  }

  /** Lists or unlists many products on the website and app, and sets their sold-out rule. */
  async setWebsiteListing(productIds: string[], change: { on_website_app?: boolean; sold_out_display?: SoldOutDisplay | null }) {
    const data: Prisma.ProductUpdateManyMutationInput = {};
    if (change.on_website_app !== undefined) data.on_website_app = change.on_website_app;
    if (change.sold_out_display !== undefined) data.sold_out_display = change.sold_out_display;
    if (Object.keys(data).length === 0) throw new BadRequestException('Nothing to change');
    const result = await this.prisma.product.updateMany({ where: { id: { in: productIds } }, data });
    return { updated: result.count };
  }

  async bulkUpdate(
    productIds: string[],
    data: { category_id?: string | null; collection_id?: string | null },
  ) {
    const updateData: any = {};
    if (data.category_id !== undefined) updateData.category_id = data.category_id;
    if (data.collection_id !== undefined) updateData.collection_id = data.collection_id;

    if (Object.keys(updateData).length === 0) return { count: 0 };

    return this.prisma.product.updateMany({
      where: {
        id: { in: productIds },
      },
      data: updateData,
    });
  }

  async getRecommendations(idOrSlug: string, options?: { publicOnly?: boolean }) {
    const visible = await websiteProductWhereNow(this.prisma);
    const product = await this.findByIdOrSlug(idOrSlug, options);
    let rule: any = null;
    if (product.category_id) {
      try {
        rule = await this.prisma.categoryRecommendationRule.findUnique({
          where: { category_id: product.category_id },
          include: {
            targets: {
              orderBy: { sort_order: 'asc' },
              include: { target_category: true },
            },
          },
        });
      } catch {
        // Rule schema might not be ready in some dev environments
      }
    }

    const maxProducts = rule?.is_enabled ? rule.max_products : 8;
    const minProducts = 3;
    const recommendations = new Map<string, any>();

    const addProducts = (newProducts: any[]) => {
      for (const p of newProducts) {
        if (p.id !== product.id && !recommendations.has(p.id) && recommendations.size < maxProducts) {
          recommendations.set(p.id, p);
        }
      }
    };

    const includeConfig = {
      category: true,
      collection: true,
      images: { orderBy: { sort_order: 'asc' as const } },
      components: true,
      branches: true,
    };

    // 0. Product-specific manual recommendations configured by Product Manager
    const recDelegate = (this.prisma as unknown as {
      productRecommendation?: {
        findMany?: (args: unknown) => Promise<Array<{ recommended_product: any }>>;
      };
    }).productRecommendation;
    if (recDelegate && typeof recDelegate.findMany === 'function') {
      const explicitRecs = await recDelegate.findMany({
        where: {
          product_id: product.id,
          recommended_product: visible,
        },
        orderBy: { sort_order: 'asc' },
        include: {
          recommended_product: { include: includeConfig },
        },
      });
      addProducts(explicitRecs.map((r) => r.recommended_product));
    }

    // 1. Predefined related categories
    if (product.category_id && rule?.is_enabled && rule.targets.length > 0) {
      for (const target of rule.targets) {
        if (recommendations.size >= maxProducts) break;
        const targetProducts = await this.prisma.product.findMany({
          where: {
            category_id: target.target_category_id,
            ...visible,
          },
          include: includeConfig,
          take: maxProducts,
          orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
        });
        addProducts(targetProducts);
      }
    }

    // 2. Additional related jewellery categories
    if (product.category_id && recommendations.size < minProducts) {
      const additionalProducts = await this.prisma.product.findMany({
        where: {
          category_id: { not: product.category_id },
          ...visible,
        },
        include: includeConfig,
        take: maxProducts,
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
      });
      addProducts(additionalProducts);
    }

    // 3. Same main collection
    if (recommendations.size < minProducts && product.collection_id) {
      const collectionProducts = await this.prisma.product.findMany({
        where: {
          collection_id: product.collection_id,
          ...visible,
        },
        include: includeConfig,
        take: maxProducts,
      });
      addProducts(collectionProducts);
    }

    // 4. Same jewellery category
    if (product.category_id && recommendations.size < minProducts) {
      const categoryProducts = await this.prisma.product.findMany({
        where: {
          category_id: product.category_id,
          ...visible,
        },
        include: includeConfig,
        take: maxProducts,
      });
      addProducts(categoryProducts);
    }

    // 5. Popular / recently added products
    if (recommendations.size < minProducts) {
      const popularProducts = await this.prisma.product.findMany({
        where: {
          ...visible,
        },
        include: includeConfig,
        take: maxProducts,
        orderBy: [{ is_featured: 'desc' }, { created_at: 'desc' }],
      });
      addProducts(popularProducts);
    }

    const resultList = Array.from(recommendations.values());
    if (resultList.length > 0 && typeof this.pricingEngine.enrichProductsWithPricing === 'function') {
      return this.pricingEngine.enrichProductsWithPricing(resultList);
    }
    return resultList;
  }

  /**
   * The three sections of the product page. A product appears in one section only, and a section without
   * real data is empty (the website then leaves it out):
   * - similar: same category, closest in metal, purity, collection and weight first
   * - bought_together: products that customers bought on the same bill, at least twice
   * - also_like: the CMS recommendations, with the existing fallbacks
   */
  async getRecommendationSections(idOrSlug: string) {
    const product = await this.findByIdOrSlug(idOrSlug, { publicOnly: true });
    const include = {
      category: true,
      collection: true,
      images: { orderBy: { sort_order: 'asc' as const } },
      components: true,
      branches: true,
      jewelleryPieces: { select: PIECE_CATALOG_SUMMARY_SELECT },
    } satisfies Prisma.ProductInclude;
    const visible = await websiteProductWhereNow(this.prisma);

    const [candidates, boughtIds, alsoLike] = await Promise.all([
      product.category_id
        ? this.prisma.product.findMany({
            where: { ...visible, category_id: product.category_id, id: { not: product.id } },
            include,
            orderBy: { created_at: 'desc' },
            take: 300,
          })
        : Promise.resolve([]),
      this.boughtTogetherIds(product.id),
      this.getRecommendations(product.id, { publicOnly: true }) as Promise<Array<{ id: string }>>,
    ]);
    const bought = boughtIds.length ? await this.prisma.product.findMany({ where: { ...visible, id: { in: boughtIds } }, include }) : [];
    bought.sort((a, b) => boughtIds.indexOf(a.id) - boughtIds.indexOf(b.id));

    const used = new Set(bought.map((p) => p.id));
    const similar = rankSimilar(product, candidates).filter((p) => !used.has(p.id)).slice(0, 12);
    similar.forEach((p) => used.add(p.id));
    return { similar, bought_together: bought, also_like: alsoLike.filter((p) => !used.has(p.id)) };
  }

  /** Other products on the same (not cancelled) bills, most often first. One shared bill is chance, not a habit. */
  private async boughtTogetherIds(productId: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<Array<{ product_id: string }>>`
      SELECT other."product_id"
      FROM "JewelleryInvoiceItem" mine
      JOIN "JewelleryInvoice" inv ON inv."id" = mine."invoice_id" AND inv."is_finalized" AND inv."status" NOT IN ('CANCELLED', 'REFUNDED')
      JOIN "JewelleryInvoiceItem" other ON other."invoice_id" = mine."invoice_id" AND other."product_id" <> mine."product_id"
      WHERE mine."product_id" = ${productId}
      GROUP BY other."product_id"
      HAVING COUNT(DISTINCT mine."invoice_id") >= 2
      ORDER BY COUNT(DISTINCT mine."invoice_id") DESC, other."product_id"
      LIMIT 8`;
    return rows.map((r) => r.product_id);
  }
}

/** Same metal counts most, then purity, diamonds, collection and a close weight. Newest first among equals. */
export function rankSimilar<T extends ProductForFacts & { collection_id: string | null }>(
  product: ProductForFacts & { collection_id: string | null },
  candidates: T[],
): T[] {
  const own = productFacts(product);
  const points = (p: T) => {
    const f = productFacts(p);
    const closeWeight = own.net_weight && f.net_weight ? Math.min(own.net_weight, f.net_weight) / Math.max(own.net_weight, f.net_weight) : 0;
    return (
      (f.primary_metal === own.primary_metal ? 4 : 0) +
      (f.purity === own.purity ? 2 : 0) +
      (f.materials.includes('DIAMOND') === own.materials.includes('DIAMOND') ? 2 : 0) +
      (product.collection_id && p.collection_id === product.collection_id ? 2 : 0) +
      closeWeight
    );
  };
  return candidates
    .map((p, i) => ({ p, i, points: points(p) }))
    .sort((a, b) => b.points - a.points || a.i - b.i)
    .map((x) => x.p);
}
