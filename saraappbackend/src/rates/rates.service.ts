import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { ComponentType, PieceStatus, Status } from '@prisma/client';
import { goldPurityFromText, rateLabel, rateMustBeSet } from '../common/utils/rate-rules.util';
import { PrismaService } from '../prisma/prisma.service';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { WebsiteRevalidator } from '../website/website-revalidator.service';
import { CreateRateDto } from './dto/create-rate.dto';
import { UpdateRateDto } from './dto/update-rate.dto';

@Injectable()
export class RatesService {
  constructor(
    private prisma: PrismaService,
    private pricingEngine: PricingEngineService,
    @Optional() private readonly websiteRevalidator?: WebsiteRevalidator,
  ) {}

  /** The website caches the rates; ask it to show the new ones straight away. */
  private refreshWebsite() {
    void this.websiteRevalidator?.refresh(['rates']);
  }

  /**
   * How many products (and tagged pieces without a product) are on hand in this purity.
   * Imported products have no metal component, so their purity is read from their text.
   */
  async countProductsInPurity(material: string, purity: string): Promise<number> {
    const mat = material.trim().toUpperCase();
    const pur = purity.trim().toUpperCase();
    const same = (value: string) => ({ equals: value, mode: 'insensitive' as const });
    const onHand = {
      is_deleted: false,
      status: { not: Status.INACTIVE },
      // A product whose pieces are all sold is no longer available
      OR: [
        { jewelleryPieces: { none: {} } },
        { jewelleryPieces: { some: { current_status: { not: PieceStatus.SOLD } } } },
      ],
    };
    const [withComponent, pieces, imported] = await Promise.all([
      this.prisma.product.count({
        where: {
          ...onHand,
          components: { some: { component_type: ComponentType.METAL, material: same(mat), purity: same(pur) } },
        },
      }),
      this.prisma.jewelleryPiece.count({
        where: { product_id: null, current_status: { not: PieceStatus.SOLD }, material: same(mat), purity: same(pur) },
      }),
      mat === 'GOLD'
        ? this.prisma.product.findMany({
            where: { ...onHand, components: { none: { component_type: ComponentType.METAL } } },
            select: { name: true, description: true, short_description: true, metadata: true },
          })
        : Promise.resolve([]),
    ]);
    return withComponent + pieces + imported.filter((p) => goldPurityFromText(p) === pur).length;
  }

  /** 0 means "not in use". Refused for metals that must have a price, and while products need it. */
  private async assertRateAllowed(material: string, purity: string, rate: number) {
    if (rate > 0) return;
    const label = rateLabel(material, purity);
    if (rateMustBeSet(material, purity)) {
      throw new BadRequestException(`${label} price cannot be 0. Please enter the price.`);
    }
    if (material.trim().toUpperCase() === 'DIAMOND') return;
    const count = await this.countProductsInPurity(material, purity);
    if (count > 0) {
      throw new BadRequestException(
        `${count} ${count === 1 ? 'product is' : 'products are'} available in ${label}, so its price cannot be 0. Please set the price first.`,
      );
    }
  }

  /** Purities priced 0 although products are available in them: staff are asked to set the price. */
  async findMissingPrices() {
    const zeroRates = await this.prisma.metalRate.findMany({ where: { is_active: true, rate: { lte: 0 } } });
    const rows = await Promise.all(
      zeroRates
        .filter((r) => r.material.trim().toUpperCase() !== 'DIAMOND')
        .map(async (r) => ({
          id: r.id,
          label: rateLabel(r.material, r.purity),
          products: await this.countProductsInPurity(r.material, r.purity),
        })),
    );
    return rows.filter((r) => r.products > 0);
  }

  async create(data: CreateRateDto, userId: string) {
    await this.assertRateAllowed(data.material, data.purity, data.rate);
    const created = await this.prisma.metalRate.create({
      data: {
        ...data,
        created_by: userId,
      },
    });

    await this.prisma.priceHistory.create({
      data: {
        rate_id: created.id,
        old_rate: created.rate,
        new_rate: created.rate,
        reason: 'Initial rate setup',
        changed_by: userId,
      },
    });

    await this.pricingEngine.recalculateAffectedProducts(created.material, created.purity);
    this.refreshWebsite();

    return created;
  }

  async findAll() {
    return this.prisma.metalRate.findMany({
      where: { is_active: true },
      orderBy: [{ material: 'asc' }, { purity: 'asc' }],
      include: {
        history: {
          orderBy: { created_at: 'desc' },
          take: 1,
        },
      },
    });
  }

  async findOne(id: string) {
    const rate = await this.prisma.metalRate.findUnique({ where: { id } });
    if (!rate) {
      throw new NotFoundException(`Rate with ID ${id} not found`);
    }
    return rate;
  }

  async updateRate(id: string, updateDto: UpdateRateDto, changedBy: string) {
    const old = await this.prisma.metalRate.findUnique({ where: { id } });
    if (!old) {
      throw new NotFoundException(`Rate with ID ${id} not found`);
    }
    await this.assertRateAllowed(old.material, old.purity, updateDto.rate);

    const updated = await this.prisma.metalRate.update({
      where: { id },
      data: { 
        rate: updateDto.rate,
        effective_from: new Date(),
      },
    });

    await this.prisma.priceHistory.create({
      data: {
        rate_id: id,
        old_rate: old.rate,
        new_rate: updateDto.rate,
        reason: updateDto.reason,
        changed_by: changedBy,
      },
    });

    await this.pricingEngine.recalculateAffectedProducts(updated.material, updated.purity);
    this.refreshWebsite();

    return updated;
  }

  async getHistory() {
    return this.prisma.priceHistory.findMany({
      orderBy: { created_at: 'desc' },
      include: {
        rate: true,
        changer: {
          select: { id: true, name: true, email: true, role: true },
        },
      },
    });
  }
}
