import { Controller, Post, Get, Body, Query, UseGuards, Req } from '@nestjs/common';
import { StaffService } from './staff.service';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { CreateQuotationDto } from './dto/create-quotation.dto';
import { CollectReceiptDto } from './dto/collect-receipt.dto';

@ApiTags('Staff Workstation')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Post('quotations')
  @Roles(Role.SALES_EXECUTIVE, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Generate live instant quotation (Sales Executive Assisted Selling)' })
  @ApiResponse({ status: 200, description: 'Quotation calculated with price breakup' })
  calculateQuotation(@Body() dto: CreateQuotationDto, @Req() req: any) {
    const staffName = req.user?.name || req.user?.email || 'Floor Sales Executive';
    return this.staffService.calculateQuotation(dto, staffName, req.user?.role);
  }

  @Post('cashier/receipts')
  @Roles(Role.CASHIER, Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Record quick POS receipt or EMI payment (Cashier Desk)' })
  @ApiResponse({ status: 200, description: 'Receipt generated' })
  recordReceipt(@Body() dto: CollectReceiptDto, @Req() req: any) {
    const cashierName = req.user?.name || req.user?.email || 'Counter Cashier';
    return this.staffService.recordReceipt(dto, cashierName);
  }

  @Get('manager/dashboard')
  @Roles(Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Store Performance Dashboard (Manager & Admin View)' })
  @ApiResponse({ status: 200, description: 'Live store KPIs and stats' })
  getManagerDashboard(@Req() req: any) {
    return this.staffService.getManagerDashboard(req.user);
  }

  @Get('manager/reports')
  @Roles(Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Indian Financial Year Scheme Opening & Collection Reports' })
  @ApiResponse({ status: 200, description: 'Indian FY report with branch, sales, and cashier breakdowns' })
  getManagerReports(
    @Req() req: any,
    @Query('branchId') branchId?: string,
    @Query('fyYear') fyYear?: string,
    @Query('month') month?: string,
  ) {
    return this.staffService.getManagerReports(req.user, {
      branchId,
      fyYear: fyYear ? parseInt(fyYear, 10) : undefined,
      month: month ? parseInt(month, 10) : undefined,
    });
  }
}
