import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { InvoicesService } from './invoices.service';
import {
  CancelPendingInvoiceDto,
  CreateInvoiceDto,
  FinalizePendingInvoiceDto,
  InspectRestockReversalDto,
  InvoiceQueryDto,
  RecordInvoicePaymentDto,
  ReverseInvoiceDto,
  SendInvoiceWhatsAppDto,
  UpdatePendingInvoiceDto,
} from './dto/create-invoice.dto';

@ApiTags('Jewellery Invoices & Purchases')
@Controller('api/invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Get('whatsapp-media/:mediaToken')
  @ApiOperation({ summary: 'Public signed media endpoint for Meta/SaraCRM invoice PDF delivery' })
  async streamWhatsAppMedia(@Param('mediaToken') mediaToken: string, @Res() res: Response) {
    const { filename, buffer } = await this.invoicesService.getPdfByWhatsAppToken(mediaToken);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get('billing-queue')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Cashier billing queue of handed-over Selling Counter Outwards' })
  getBillingQueue(@Request() req: any, @Query('branchId') branchId?: string) {
    return this.invoicesService.getBillingQueue(req.user, branchId);
  }

  @Post()
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'Create invoice (finalized by Cashier/Manager/Admin, or PENDING by Special-Day Sales Executive)' })
  createInvoice(
    @Request() req: any,
    @Body() dto: CreateInvoiceDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) {
      dto.request_key = idempotencyKey;
    }
    return this.invoicesService.createInvoice(req.user, dto);
  }

  @Patch(':id/pending')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Cashier / Manager / Admin updates a PENDING invoice (items, discount, scheme) before finalization' })
  updatePendingInvoice(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdatePendingInvoiceDto,
  ) {
    return this.invoicesService.updatePendingInvoice(req.user, id, dto);
  }

  @Post(':id/finalize')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Cashier / Manager / Admin reviews, collects payment, and finalizes a PENDING invoice' })
  finalizePendingInvoice(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: FinalizePendingInvoiceDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) {
      dto.request_key = idempotencyKey;
    }
    return this.invoicesService.finalizePendingInvoice(req.user, id, dto);
  }

  @Post(':id/cancel-pending')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Cashier / Manager / Admin cancels a PENDING invoice and releases piece reservations' })
  cancelPendingInvoice(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: CancelPendingInvoiceDto,
  ) {
    return this.invoicesService.cancelPendingInvoice(req.user, id, dto);
  }

  @Get('my-purchases')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: 'Customer views own jewellery buying history across all branches' })
  getMyPurchases(@Request() req: any) {
    return this.invoicesService.findCustomerPurchases(req.user.userId);
  }

  @Get()
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'List jewellery invoices (all branches for Super Admin/Admin; assigned branch for staff)' })
  findInvoices(@Request() req: any, @Query() query: InvoiceQueryDto) {
    return this.invoicesService.findInvoices(req.user, query);
  }

  @Get('choices')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'Every value of a choice column of the bills table, with how many bills have it' })
  invoiceChoices(@Request() req: any, @Query() query: InvoiceQueryDto, @Query('column') column: string) {
    return this.invoicesService.invoiceChoices(req.user, query, column ?? '');
  }

  @Get('totals')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'Count and totals of the invoices that the same search and filters find' })
  invoiceTotals(@Request() req: any, @Query() query: InvoiceQueryDto) {
    return this.invoicesService.invoiceTotals(req.user, query);
  }

  @Get(':id/pdf')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER, Role.CUSTOMER)
  @ApiOperation({ summary: 'Print or Reprint finalized jewellery invoice PDF' })
  async downloadInvoicePdf(
    @Request() req: any,
    @Param('id') id: string,
    @Query('reprint') reprint: string | undefined,
    @Res() res: Response,
  ) {
    const recordPrint = reprint !== 'preview';
    const { filename, buffer } = await this.invoicesService.generateInvoicePdf(
      req.user,
      id,
      recordPrint,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    res.send(buffer);
  }

  @Get(':id')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER, Role.CUSTOMER)
  @ApiOperation({ summary: 'Get itemized invoice details' })
  findOne(@Request() req: any, @Param('id') id: string) {
    return this.invoicesService.findOne(req.user, id);
  }

  @Post(':id/payments')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Record balance payment against partially paid invoice' })
  recordBalancePayment(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: RecordInvoicePaymentDto,
  ) {
    return this.invoicesService.recordBalancePayment(req.user, id, dto);
  }

  @Post(':id/send-whatsapp')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Send finalized invoice PDF on WhatsApp via SaraCRM (customer-requested only)' })
  sendWhatsApp(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: SendInvoiceWhatsAppDto,
  ) {
    return this.invoicesService.sendInvoiceOnWhatsApp(req.user, id, dto);
  }

  @Post(':id/whatsapp/:attemptId/retry')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Retry failed WhatsApp invoice delivery on same finalized invoice' })
  retryWhatsApp(
    @Request() req: any,
    @Param('id') id: string,
    @Param('attemptId') attemptId: string,
  ) {
    return this.invoicesService.retryInvoiceWhatsApp(req.user, id, attemptId);
  }

  @Post(':id/reverse')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Supervisor-authorized invoice reversal or sale return' })
  reverseInvoice(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ReverseInvoiceDto,
  ) {
    return this.invoicesService.reverseInvoice(req.user, id, dto);
  }

  @Post('reversals/:reversalId/restock')
  @ApiBearerAuth()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Record physical item inspection and restock decision after invoice reversal' })
  inspectRestock(
    @Request() req: any,
    @Param('reversalId') reversalId: string,
    @Body() dto: InspectRestockReversalDto,
  ) {
    return this.invoicesService.inspectAndRestockReversal(req.user, reversalId, dto);
  }
}
