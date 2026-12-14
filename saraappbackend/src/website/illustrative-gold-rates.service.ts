import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { WebsiteRevalidator } from './website-revalidator.service';

export const ILLUSTRATIVE_MONTHS = 10;

export type IllustrativeGoldRateRow = {
  month: number;
  rate_per_gram: number | null;
  rate_per_10g: number | null;
};

/**
 * 22K rates for the Suvarna Samruddhi "Illustrative Gold Accumulation Example" table.
 * Staff enter one 22K rate per gram for each scheme month (1-10) in CMS; the website and
 * app show it per 10 gm. No outside rate provider is called.
 */
@Injectable()
export class IllustrativeGoldRatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly revalidator: WebsiteRevalidator,
  ) {}

  async list(): Promise<{ months: IllustrativeGoldRateRow[]; updated_at: Date | null }> {
    const rows = await this.prisma.illustrativeGoldRate.findMany({ orderBy: { month: 'asc' } });
    const byMonth = new Map(rows.map((r) => [r.month, Number(r.rate_per_gram)]));
    const months = Array.from({ length: ILLUSTRATIVE_MONTHS }, (_, i) => {
      const perGram = byMonth.get(i + 1);
      const valid = perGram !== undefined && Number.isFinite(perGram) && perGram > 0;
      return {
        month: i + 1,
        rate_per_gram: valid ? perGram : null,
        rate_per_10g: valid ? Math.round(perGram * 10 * 100) / 100 : null,
      };
    });
    const updated = rows.reduce<Date | null>((latest, r) => (!latest || r.updated_at > latest ? r.updated_at : latest), null);
    return { months, updated_at: updated };
  }

  /** Body: { rates: [{ month: 1, rate_per_gram: 13835 }, ...] } with all 10 months. */
  async update(body: unknown) {
    const rates = (body as { rates?: unknown } | null)?.rates;
    if (!Array.isArray(rates) || rates.length !== ILLUSTRATIVE_MONTHS) {
      throw new BadRequestException(`Send rates for all ${ILLUSTRATIVE_MONTHS} months`);
    }
    const seen = new Set<number>();
    const clean = rates.map((r: { month?: unknown; rate_per_gram?: unknown }) => {
      const month = Number(r?.month);
      const rate = Number(r?.rate_per_gram);
      if (!Number.isInteger(month) || month < 1 || month > ILLUSTRATIVE_MONTHS || seen.has(month)) {
        throw new BadRequestException('Each month (1-10) must appear exactly once');
      }
      if (!Number.isFinite(rate) || rate < 1000 || rate > 100000) {
        throw new BadRequestException(`Month ${month}: enter the 22K rate per gram (between ₹1,000 and ₹1,00,000)`);
      }
      seen.add(month);
      return { month, rate_per_gram: new Prisma.Decimal(rate.toFixed(2)) };
    });

    await this.prisma.$transaction(
      clean.map((r) =>
        this.prisma.illustrativeGoldRate.upsert({
          where: { month: r.month },
          create: r,
          update: { rate_per_gram: r.rate_per_gram },
        }),
      ),
    );
    void this.revalidator.refresh();
    return this.list();
  }
}
