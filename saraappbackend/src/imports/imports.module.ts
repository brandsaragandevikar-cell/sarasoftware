import { Module } from '@nestjs/common';
import { ImportsService } from './imports.service';
import { ImportsController } from './imports.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [PrismaModule, PricingEngineModule, StorageModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
