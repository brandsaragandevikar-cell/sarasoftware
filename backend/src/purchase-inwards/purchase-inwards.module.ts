import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StockLedgerModule } from '../stock-ledger/stock-ledger.module';
import { PurchaseInwardsController } from './purchase-inwards.controller';
import { PurchaseInwardsService } from './purchase-inwards.service';

@Module({
  imports: [PrismaModule, StockLedgerModule],
  controllers: [PurchaseInwardsController],
  providers: [PurchaseInwardsService],
  exports: [PurchaseInwardsService],
})
export class PurchaseInwardsModule {}
