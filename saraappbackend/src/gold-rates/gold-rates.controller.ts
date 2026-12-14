import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { GoldRatesService } from './gold-rates.service';

@ApiTags('Public Rates')
@Controller('api/gold-accumulation-rates')
export class GoldAccumulationRatesController {
  constructor(private readonly goldRates: GoldRatesService) {}

  @Get()
  @ApiOperation({
    summary: 'India-wide 22K monthly average rates (All India Bullion history, 24K x 0.916) for the illustrative table',
  })
  @ApiQuery({ name: 'months', required: false, description: 'Number of months (fixed at 10 for the scheme table)' })
  getRates(@Query('months') months?: string) {
    const n = Number(months);
    const count = Number.isInteger(n) && n >= 1 && n <= 12 ? n : 10;
    return this.goldRates.getAccumulationRates(count);
  }
}
