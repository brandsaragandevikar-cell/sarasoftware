import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GoldAccumulationRatesController } from './gold-rates.controller';
import { GoldRatesService } from './gold-rates.service';

@Module({
  imports: [PrismaModule],
  controllers: [GoldAccumulationRatesController],
  providers: [GoldRatesService],
  exports: [GoldRatesService],
})
export class GoldRatesModule {}
