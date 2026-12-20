import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { BillPriceReportService } from './bill-price-report.service';
import { PriceSetupService } from './price-setup.service';
import { PricingEngineController } from './pricing-engine.controller';
import { PricingEngineService } from './pricing-engine.service';
import { PricingRulesController } from './pricing-rules.controller';
import { PricingRulesService } from './pricing-rules.service';
import { ProductPriceHistoryService } from './product-price-history.service';

@Module({
  imports: [PrismaModule],
  controllers: [PricingEngineController, PricingRulesController],
  providers: [PricingEngineService, PricingRulesService, ProductPriceHistoryService, PriceSetupService, BillPriceReportService],
  exports: [PricingEngineService, ProductPriceHistoryService],
})
export class PricingEngineModule {}
