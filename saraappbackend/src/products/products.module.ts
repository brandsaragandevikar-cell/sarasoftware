import { Module } from '@nestjs/common';
import { ProductsController } from './products.controller';
import { PublicProductsController } from './public-products.controller';
import { ProductsService } from './products.service';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { StockLedgerModule } from '../stock-ledger/stock-ledger.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, PricingEngineModule, StockLedgerModule, StorageModule],
  controllers: [ProductsController, PublicProductsController],
  providers: [ProductsService],
  exports: [ProductsService],
})
export class ProductsModule { }
