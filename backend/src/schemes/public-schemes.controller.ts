import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SchemesService } from './schemes.service';

@ApiTags('Public Schemes Config')
@Controller('api/schemes/config')
export class PublicSchemesController {
  constructor(private readonly schemesService: SchemesService) {}

  @Get()
  @ApiOperation({ summary: 'Get active Gold SIP scheme configuration (allowed amounts, terms, due dates)' })
  async getConfig(@Query('code') code?: string) {
    return this.schemesService.getSchemeConfig(code || 'SUVARNA_SAMRUDDHI');
  }
}
