import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { StockLedgerModule } from '../stock-ledger/stock-ledger.module';
import { SellingCountersController } from './selling-counters.controller';
import { SellingCountersService } from './selling-counters.service';

@Module({
  imports: [PrismaModule, StockLedgerModule],
  controllers: [SellingCountersController],
  providers: [SellingCountersService],
  exports: [SellingCountersService],
})
export class SellingCountersModule {}
