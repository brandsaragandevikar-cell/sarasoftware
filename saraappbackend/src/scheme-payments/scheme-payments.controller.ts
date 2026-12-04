import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { SchemePaymentsService } from './scheme-payments.service';
import {
  RecordSchemePaymentDto,
  InitiateRazorpayOrderDto,
  VerifyRazorpayPaymentDto,
  RecordPaymentFailureDto,
} from './dto/record-payment.dto';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { PaymentStatus, Role } from '@prisma/client';

@ApiTags('Scheme Payments')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/scheme-payments')
export class SchemePaymentsController {
  constructor(private readonly schemePaymentsService: SchemePaymentsService) {}

  @Post()
  @Roles(Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Cashier records installment payment and generates receipt' })
  async recordPayment(@Request() req: any, @Body() dto: RecordSchemePaymentDto) {
    return this.schemePaymentsService.recordPayment(req.user, dto);
  }

  @Post('initiate')
  @ApiOperation({ summary: 'Customer initiates Razorpay order for installment payment' })
  async initiateRazorpayOrder(@Request() req: any, @Body() dto: InitiateRazorpayOrderDto) {
    return this.schemePaymentsService.initiateRazorpayOrder(req.user.userId, dto);
  }

  @Post('verify')
  @ApiOperation({ summary: 'Verify Razorpay payment signature and credit 22K gold weight' })
  async verifyRazorpayPayment(@Request() req: any, @Body() dto: VerifyRazorpayPaymentDto) {
    return this.schemePaymentsService.verifyRazorpayPayment(req.user.userId, dto);
  }

  @Post('record-failure')
  @ApiOperation({ summary: 'Log a failed Razorpay payment attempt without locking scheme' })
  async recordPaymentFailure(@Request() req: any, @Body() dto: RecordPaymentFailureDto) {
    return this.schemePaymentsService.recordPaymentFailure(req.user.userId, dto);
  }

  @Get('attempts')
  @Roles(Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Admin/Manager lists failed, pending, and refunded payment attempts' })
  async getPaymentAttempts(
    @Query('status') status?: PaymentStatus,
    @Query('schemeId') schemeId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.schemePaymentsService.getPaymentAttempts({
      status,
      schemeId,
      limit: limit ? parseInt(limit, 10) : 100,
    });
  }

  @Get('cashier-history')
  @Roles(Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Cashier lists recorded receipts with date and branch filters' })
  async getCashierHistory(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('onlyMine') onlyMine?: string,
    @Query('date') date?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.schemePaymentsService.getCashierHistory(req.user, {
      branchId,
      onlyMine: onlyMine !== 'false',
      date,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0,
    });
  }

  @Get('receipt/:receiptNumber')
  @Roles(Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get full receipt details by receipt number (staff only)' })
  async getReceipt(@Param('receiptNumber') receiptNumber: string) {
    return this.schemePaymentsService.getReceipt(receiptNumber);
  }
}
