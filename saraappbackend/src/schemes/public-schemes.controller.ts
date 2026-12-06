import { Controller, Get, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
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

/** Receipt PDFs behind short-lived signed links (no bearer token, so the phone browser can download them). */
@ApiTags('Public Scheme Receipts')
@Controller('api/public/scheme-receipts')
export class PublicSchemeReceiptsController {
  constructor(private readonly schemesService: SchemesService) {}

  @Get(':receiptNumber/pdf')
  @ApiOperation({ summary: 'Download a scheme installment receipt PDF via a signed link from the app' })
  async downloadReceiptPdf(
    @Param('receiptNumber') receiptNumber: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.schemesService.generateReceiptPdfFromSignedLink(
      receiptNumber,
      Number(exp),
      sig,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'private, no-store',
    });
    res.end(buffer);
  }
}

/** Full statement PDFs behind short-lived signed links (no bearer token, so the phone browser can download them). */
@ApiTags('Public Scheme Statements')
@Controller('api/public/scheme-statements')
export class PublicSchemeStatementsController {
  constructor(private readonly schemesService: SchemesService) {}

  @Get(':schemeId/pdf')
  @ApiOperation({ summary: 'Download a full scheme statement PDF via a signed link from the app' })
  async downloadStatementPdf(
    @Param('schemeId') schemeId: string,
    @Query('exp') exp: string,
    @Query('sig') sig: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.schemesService.generateStatementPdfFromSignedLink(schemeId, Number(exp), sig);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
      'Cache-Control': 'private, no-store',
    });
    res.end(buffer);
  }
}
