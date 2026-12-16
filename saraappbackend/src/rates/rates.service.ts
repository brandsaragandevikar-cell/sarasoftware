import { Injectable, NotFoundException, Optional } from '@nestjs/common';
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

  async create(data: CreateRateDto, userId: string) {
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
