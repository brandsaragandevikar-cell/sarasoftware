import { Body, Controller, Get, Param, Post, Put, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  CreateDepartmentDto,
  CreatePurityDto,
  CreateSellingCounterDto,
  CreateSupplierDto,
  UpdateDepartmentDto,
  UpdateSellingCounterDto,
  UpdateSupplierDto,
  UpsertBillingConfigDto,
  UpsertDocumentSeriesDto,
} from './dto/masters.dto';
import { MastersService } from './masters.service';

@ApiTags('Masters & Configuration')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/masters')
export class MastersController {
  constructor(private readonly mastersService: MastersService) {}

  @Get('departments')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'List departments under branches' })
  listDepartments(@Query('branchId') branchId?: string) {
    return this.mastersService.listDepartments(branchId);
  }

  @Post('departments')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  createDepartment(@Body() dto: CreateDepartmentDto) {
    return this.mastersService.createDepartment(dto);
  }

  @Put('departments/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  updateDepartment(@Param('id') id: string, @Body() dto: UpdateDepartmentDto) {
    return this.mastersService.updateDepartment(id, dto);
  }

  @Get('counters')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  @ApiOperation({ summary: 'List selling counters (scoped by branch for branch staff)' })
  listCounters(
    @Request() req: any,
    @Query('branchId') branchId?: string,
    @Query('activeOnly') activeOnly?: string,
  ) {
    return this.mastersService.listCounters(req.user, branchId, activeOnly === 'true');
  }

  @Post('counters')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  createCounter(@Body() dto: CreateSellingCounterDto) {
    return this.mastersService.createCounter(dto);
  }

  @Put('counters/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  updateCounter(@Param('id') id: string, @Body() dto: UpdateSellingCounterDto) {
    return this.mastersService.updateCounter(id, dto);
  }

  @Get('suppliers')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.PURCHASE_OPERATOR, Role.BARCODE_OPERATOR)
  listSuppliers(@Query('activeOnly') activeOnly?: string) {
    return this.mastersService.listSuppliers(activeOnly === 'true');
  }

  @Post('suppliers')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PURCHASE_OPERATOR)
  createSupplier(@Body() dto: CreateSupplierDto) {
    return this.mastersService.createSupplier(dto);
  }

  @Put('suppliers/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PURCHASE_OPERATOR)
  updateSupplier(@Param('id') id: string, @Body() dto: UpdateSupplierDto) {
    return this.mastersService.updateSupplier(id, dto);
  }

  @Get('purities')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.PURCHASE_OPERATOR,
    Role.BARCODE_OPERATOR,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
    Role.PRODUCT_MANAGER,
    Role.PRICE_MANAGER,
  )
  listPurities() {
    return this.mastersService.listPurities();
  }

  @Post('purities')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  createPurity(@Body() dto: CreatePurityDto) {
    return this.mastersService.createPurity(dto);
  }

  @Get('document-series')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  listDocumentSeries() {
    return this.mastersService.listDocumentSeries();
  }

  @Post('document-series')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  upsertDocumentSeries(@Body() dto: UpsertDocumentSeriesDto) {
    return this.mastersService.upsertDocumentSeries(dto);
  }

  @Get('billing-config')
  @Roles(
    Role.SUPER_ADMIN,
    Role.ADMIN,
    Role.SUPERVISOR,
    Role.MANAGER,
    Role.SALES_EXECUTIVE,
    Role.CASHIER,
  )
  getBillingConfig(@Query('branchId') branchId?: string) {
    return this.mastersService.getBillingConfigs(branchId);
  }

  @Put('billing-config')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  upsertBillingConfig(@Request() req: any, @Body() dto: UpsertBillingConfigDto) {
    return this.mastersService.upsertBillingConfig(req.user.userId, dto);
  }
}
