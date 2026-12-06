import {
  Controller,
  Post,
  Get,
  Patch,
  Put,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SchemesService } from './schemes.service';
import {
  SelfEnrollDto,
  SalesOpenSchemeDto,
  UpdateSchemeAmountDto,
  CancelSchemeRequestDto,
  UpdateSchemeConfigDto,
} from './dto/create-scheme.dto';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role, SchemeStatus, SchemeOpeningSource } from '@prisma/client';

@ApiTags('Jewellery Schemes')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/schemes')
export class SchemesController {
  constructor(private readonly schemesService: SchemesService) {}

  @Put('config')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Super Admin updates Gold SIP configuration without altering existing accounts' })
  async updateConfig(@Request() req: any, @Body() dto: UpdateSchemeConfigDto, @Query('code') code?: string) {
    return this.schemesService.updateSchemeConfig(req.user.userId, code || 'SUVARNA_SAMRUDDHI', dto);
  }

  @Post('self-enroll')
  @ApiOperation({ summary: 'Customer Self-Enrollment in Suvarna Samruddhi Gold SIP' })
  async selfEnroll(@Request() req: any, @Body() dto: SelfEnrollDto) {
    return this.schemesService.selfEnroll(req.user.userId, dto);
  }

  @Patch(':id/amount')
  @ApiOperation({ summary: 'Customer updates monthly installment before first payment locks amount' })
  async updateAmount(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateSchemeAmountDto) {
    return this.schemesService.updatePreActivationAmount(id, req.user.userId, dto.monthly_installment);
  }

  @Post(':id/cancel-request')
  @ApiOperation({ summary: 'Customer requests scheme cancellation with consequence acknowledgement' })
  async requestCancellation(@Request() req: any, @Param('id') id: string, @Body() dto: CancelSchemeRequestDto) {
    return this.schemesService.requestCancellation(id, req.user.userId, dto);
  }

  @Post(':id/cancel-approve')
  @Roles(Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Admin approves cancellation request (principal refund only)' })
  async approveCancellation(@Request() req: any, @Param('id') id: string, @Body('reason') reason?: string) {
    return this.schemesService.approveCancellation(id, req.user.userId, reason);
  }

  @Post('lifecycle/sync')
  @Roles(Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Run lifecycle transitions (maturity, 1st-of-month bonus credit, overdue auto-cancel)' })
  async syncAllLifecycles() {
    return this.schemesService.syncAllActiveLifecycles();
  }

  @Post('sales-open')
  @Roles(Role.SALES_EXECUTIVE, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Sales Executive opens scheme on behalf of Customer' })
  async salesOpenScheme(@Request() req: any, @Body() dto: SalesOpenSchemeDto) {
    return this.schemesService.salesOpenScheme(req.user, dto);
  }

  @Get('my-schemes')
  @ApiOperation({ summary: 'Customer gets their own active, pending, completed, matured, and cancelled SIPs' })
  async getMySchemes(@Request() req: any) {
    return this.schemesService.getCustomerSchemes(req.user.userId);
  }

  @Get(':id/statement')
  @ApiOperation({ summary: 'Get 10-installment passbook statement with payment attempts, gold rates, and bonus' })
  async getSchemeStatement(@Request() req: any, @Param('id') id: string) {
    return this.schemesService.getSchemeStatement(id, req.user.userId, req.user.role);
  }

  @Post(':id/statement/download-link')
  @ApiOperation({ summary: 'Get a short-lived signed link to download the full statement PDF (for phones)' })
  async createStatementDownloadLink(@Request() req: any, @Param('id') id: string) {
    return this.schemesService.createStatementDownloadLink(id, req.user.userId, req.user.role);
  }

  @Post(':id/receipts/:receiptNumber/download-link')
  @ApiOperation({ summary: 'Get a short-lived signed link to download one installment receipt PDF' })
  async createReceiptDownloadLink(
    @Request() req: any,
    @Param('id') id: string,
    @Param('receiptNumber') receiptNumber: string,
  ) {
    return this.schemesService.createReceiptDownloadLink(id, receiptNumber, req.user.userId, req.user.role);
  }

  @Get(':id/statement/pdf')
  @ApiOperation({ summary: 'Download verified complete PDF statement' })
  async downloadStatementPdf(@Request() req: any, @Param('id') id: string, @Res() res: Response) {
    const { buffer, filename } = await this.schemesService.generateStatementPdf(id, req.user.userId, req.user.role);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    res.end(buffer);
  }

  @Get()
  @Roles(Role.SALES_EXECUTIVE, Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Staff/Manager list and search schemes by branch, status, or customer' })
  async findSchemes(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('search') search?: string,
    @Query('status') status?: SchemeStatus,
    @Query('openingSource') openingSource?: SchemeOpeningSource,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.schemesService.findSchemes(
      {
        branchId,
        search,
        status,
        openingSource,
        limit: limit ? parseInt(limit, 10) : 50,
        offset: offset ? parseInt(offset, 10) : 0,
      },
      req.user,
    );
  }
}
