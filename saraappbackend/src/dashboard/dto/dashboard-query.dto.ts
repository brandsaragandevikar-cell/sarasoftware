import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { PERIODS, RANGES, type PeriodDays, type SalesRange } from '../dashboard.util';

export class OverviewQueryDto {
  @ApiPropertyOptional({ enum: PERIODS, default: 30, description: 'Last days, today included' })
  @IsOptional()
  @Type(() => Number)
  @IsIn(PERIODS)
  days: PeriodDays = 30;
}

export class SalesQueryDto {
  @ApiPropertyOptional({ enum: RANGES, default: '1M' })
  @IsOptional()
  @IsIn(RANGES)
  range: SalesRange = '1M';
}
