import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { StockLedgerModule } from '../stock-ledger/stock-ledger.module';
import { BarcodeDeptController } from './barcode-dept.controller';
import { BarcodeDeptService } from './barcode-dept.service';

@Module({
  imports: [PrismaModule, StockLedgerModule, PricingEngineModule],
  controllers: [BarcodeDeptController],
  providers: [BarcodeDeptService],
  exports: [BarcodeDeptService],
})
export class BarcodeDeptModule {}
