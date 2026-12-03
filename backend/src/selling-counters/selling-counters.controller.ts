import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CounterOutwardStatus, Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  ConfirmCashierReceiptDto,
  ConfirmReturnHandoverDto,
  CreateCounterOutwardDto,
  ReceiveCounterInwardDto,
  ResolveDiscrepancyDto,
  ReturnHandoverDto,
} from './dto/selling-counters.dto';
import { SellingCountersService } from './selling-counters.service';

@ApiTags('Branch Selling Counter')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/selling-counters')
export class SellingCountersController {
  constructor(private readonly sellingCountersService: SellingCountersService) {}

  @Get('pending-inwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'List pending MAIN Barcode Outward dispatches for authorized branch/counter' })
  getPendingInwards(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('counterId') counterId?: string,
  ) {
    return this.sellingCountersService.getPendingInwards(req.user, branchId, counterId);
  }

  @Post('inwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Receive & scan pieces from MAIN Barcode Outward into counter stock' })
  receiveInward(
    @Request() req: any,
    @Body() dto: ReceiveCounterInwardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) dto.request_key = idempotencyKey;
    return this.sellingCountersService.receiveCounterInward(req.user, dto);
  }

  @Get('inwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  listInwards(@Request() req: any, @Query('branchId') branchId?: string) {
    return this.sellingCountersService.listCounterInwards(req.user, branchId);
  }

  @Post('inwards/items/:itemId/resolve')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Supervisor resolution for counter inward discrepancy (Missing/Damaged/Mismatch)' })
  resolveDiscrepancy(
    @Request() req: any,
    @Param('itemId') itemId: string,
    @Body() dto: ResolveDiscrepancyDto,
  ) {
    return this.sellingCountersService.resolveDiscrepancy(req.user, itemId, dto);
  }

  @Get('stock')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'List Available at Counter pieces for Sales Executive handover' })
  getCounterStock(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('counterId') counterId?: string,
  ) {
    return this.sellingCountersService.getAvailableCounterStock(req.user, branchId, counterId);
  }

  @Post('outwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Create Selling Counter Outward (handover pieces to Cashier Pending Billing)' })
  createOutward(
    @Request() req: any,
    @Body() dto: CreateCounterOutwardDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    if (idempotencyKey && !dto.request_key) dto.request_key = idempotencyKey;
    return this.sellingCountersService.createCounterOutward(req.user, dto);
  }

  @Get('outwards')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  listOutwards(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('status') status?: CounterOutwardStatus,
  ) {
    return this.sellingCountersService.listCounterOutwards(req.user, branchId, status);
  }

  @Get('outwards/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'Get Selling Counter Outward detail with piece-wise invoice & return history' })
  getOutward(@Request() req: any, @Param('id') id: string) {
    return this.sellingCountersService.getCounterOutwardById(req.user, id);
  }

  @Post('outwards/:id/confirm-cashier-receipt')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Cashier scans physically received pieces to take custody before billing' })
  confirmCashierReceipt(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ConfirmCashierReceiptDto,
  ) {
    return this.sellingCountersService.confirmCashierReceipt(req.user, id, dto);
  }

  @Post('outwards/:id/request-return')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Cashier or staff initiates partial/full return handover when customer cancels' })
  requestReturn(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ReturnHandoverDto,
  ) {
    return this.sellingCountersService.requestReturnHandover(req.user, id, dto);
  }

  @Post('outwards/:id/confirm-return')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Sales Executive confirms physical return receipt and restores returned pieces to Available' })
  confirmReturn(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto?: ConfirmReturnHandoverDto,
  ) {
    return this.sellingCountersService.confirmReturnHandover(req.user, id, dto);
  }
}
