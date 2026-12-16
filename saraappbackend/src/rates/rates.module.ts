import { Module } from '@nestjs/common';
import { RatesService } from './rates.service';
import { RatesController } from './rates.controller';
import { PublicRatesController } from './public-rates.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { WebsiteModule } from '../website/website.module';

@Module({
  imports: [PrismaModule, PricingEngineModule, WebsiteModule],
  controllers: [RatesController, PublicRatesController],
  providers: [RatesService],
  exports: [RatesService],
})
export class RatesModule {}
