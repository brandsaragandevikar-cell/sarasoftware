import { Controller, Get } from '@nestjs/common';
import { RatesService } from './rates.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('Public Rates')
@Controller('api/rates')
export class PublicRatesController {
  constructor(private readonly ratesService: RatesService) {}

  @Get()
  @ApiOperation({ summary: 'Get current active metal and diamond rates (public)' })
  @ApiResponse({ status: 200, description: 'List of current active bullion & diamond rates' })
  findAll() {
    return this.ratesService.findPublic();
  }
}
