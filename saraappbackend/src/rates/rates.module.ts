import { Module } from '@nestjs/common';
import { PricingSchedulerService } from './pricing-scheduler.service';
import { RatesService } from './rates.service';
import { RatesController } from './rates.controller';
import { PublicRatesController } from './public-rates.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { WebsiteModule } from '../website/website.module';

@Module({
  imports: [PrismaModule, PricingEngineModule, WebsiteModule],
  controllers: [RatesController, PublicRatesController],
  providers: [RatesService, PricingSchedulerService],
  exports: [RatesService],
})
export class RatesModule {}
