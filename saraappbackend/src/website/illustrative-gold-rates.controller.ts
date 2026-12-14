import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IllustrativeGoldRatesService } from './illustrative-gold-rates.service';

/** Public: the 10 monthly 22K rates for the Illustrative Gold Accumulation table (website + app). */
@ApiTags('Public Rates')
@Controller('api/gold-accumulation-rates')
export class IllustrativeGoldRatesPublicController {
  constructor(private readonly rates: IllustrativeGoldRatesService) {}

  @Get()
  @ApiOperation({ summary: '22K rate per gram and per 10 gm for scheme months 1-10 (set in CMS)' })
  list() {
    return this.rates.list();
  }
}
