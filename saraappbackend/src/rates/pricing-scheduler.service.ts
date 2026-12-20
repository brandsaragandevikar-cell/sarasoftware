import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { ApprovalStatus } from '@prisma/client';
import { PricingEngineService } from '../pricing-engine/pricing-engine.service';
import { ProductPriceHistoryService } from '../pricing-engine/product-price-history.service';
import { PrismaService } from '../prisma/prisma.service';
import { RatesService } from './rates.service';

const POLL_MS = 10_000;

/**
 * Starts planned rates and rules at their time. The free server sleeps when nobody uses it, so the first check runs
 * before the server answers its first request: nobody ever sees a rate that should already have changed.
 */
@Injectable()
export class PricingSchedulerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PricingSchedulerService.name);
  private timer: NodeJS.Timeout | null = null;
  private lastCheck: Date | null = null;
  private running: Promise<void> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly rates: RatesService,
    private readonly pricing: PricingEngineService,
    private readonly productPrices: ProductPriceHistoryService,
  ) {}

  async onApplicationBootstrap() {
    if (process.env.PRICING_WORKER === 'off') return;
    await this.safeTick();
    this.schedule();
  }

  async onApplicationShutdown() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.running;
  }

  private schedule() {
    this.timer = setTimeout(() => {
      void this.safeTick().finally(() => {
        if (this.timer) this.schedule();
      });
    }, POLL_MS);
    this.timer.unref();
  }

  private safeTick() {
    this.running = this.tick().catch((err: unknown) => {
      this.logger.warn(`Planned price changes could not be checked, will retry: ${err instanceof Error ? err.message : String(err)}`);
    });
    return this.running;
  }

  async tick(now = new Date()) {
    await this.rates.applyDue(now);
    const since = this.lastCheck;
    const rulesMoved =
      since === null ||
      (await this.prisma.pricingRule.count({
        where: {
          status: ApprovalStatus.APPROVED,
          OR: [{ starts_at: { gt: since, lte: now } }, { ends_at: { gt: since, lte: now } }],
        },
      })) > 0;
    if (rulesMoved) {
      this.pricing.invalidateCache();
      // Prices changed by the clock alone: tell search and the website too
      if ((await this.productPrices.record()) > 0) await this.prisma.searchOutbox.create({ data: { product_id: null } });
    }
    this.lastCheck = now;
  }
}
