import { Module } from '@nestjs/common';
import { ImportsService } from './imports.service';
import { ImportsController } from './imports.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { PricingEngineModule } from '../pricing-engine/pricing-engine.module';

@Module({
  imports: [PrismaModule, PricingEngineModule],
  controllers: [ImportsController],
  providers: [ImportsService],
})
export class ImportsModule {}
