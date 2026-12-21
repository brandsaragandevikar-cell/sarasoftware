import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { DeletionRequestStatus, Role } from '@prisma/client';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CustomersService } from './customers.service';
import {
  CreateCustomerDto,
  CustomerQueryDto,
  RequestCustomerDeletionDto,
  ReviewDeletionRequestDto,
  UpdateCustomerByAdminDto,
  UpdateCustomerDetailsDto,
} from './dto/create-customer.dto';

@ApiTags('Customers & Cross-Branch History')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Get('customers/lookup')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.SALES_EXECUTIVE, Role.CASHIER)
  @ApiOperation({ summary: 'Cross-branch lookup of customer by mobile number to avoid duplicates' })
  lookupByPhone(@Query('phone') phone: string) {
    return this.customersService.lookupByPhone(phone);
  }

  @Get('customers/deletion-requests')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'List customer deletion requests for review or status tracking' })
  listDeletionRequests(@Request() req: any, @Query('status') status?: DeletionRequestStatus) {
    return this.customersService.listDeletionRequests(req.user, status);
  }

  @Post('customers/deletion-requests/:requestId/review')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Cashier / Manager / Admin reviews deletion request (deletes only if 0 invoices/schemes/payments)' })
  reviewDeletionRequest(
    @Request() req: any,
    @Param('requestId') requestId: string,
    @Body() dto: ReviewDeletionRequestDto,
  ) {
    return this.customersService.reviewDeletionRequest(req.user, requestId, dto);
  }

  @Get('customers')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'List customers for Cashier or Special-Day enabled Sales Executive' })
  listStaffCustomers(@Request() req: any, @Query() query: CustomerQueryDto) {
    return this.customersService.listStaffCustomers(req.user, query);
  }

  @Post('customers')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Register customer (Sales Executive requires Special-Day Billing ON)' })
  createOrLink(@Request() req: any, @Body() dto: CreateCustomerDto) {
    return this.customersService.createOrLinkByStaff(req.user, dto);
  }

  @Patch('customers/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Update customer details (Sales Executive requires Special-Day Billing ON)' })
  updateCustomerByStaff(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerDetailsDto,
  ) {
    return this.customersService.updateCustomerByStaff(req.user, id, dto);
  }

  @Post('customers/:id/deletion-requests')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER, Role.SALES_EXECUTIVE)
  @ApiOperation({ summary: 'Submit a customer deletion request for Cashier review' })
  requestDeletion(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: RequestCustomerDeletionDto,
  ) {
    return this.customersService.requestCustomerDeletion(req.user, id, dto);
  }

  @Delete('customers/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.CASHIER)
  @ApiOperation({ summary: 'Authorized Cashier / Manager / Admin permanently deletes customer with 0 invoices/schemes/payments' })
  deleteCustomer(
    @Request() req: any,
    @Param('id') id: string,
    @Query('reason') reason?: string,
  ) {
    return this.customersService.deleteCustomerByAuthorizedStaff(req.user, id, reason);
  }

  @Get('admin/customers')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: List all customers across all branches with spend summary' })
  listAllCustomers(@Query() query: CustomerQueryDto) {
    return this.customersService.findAllAdmin(query);
  }

  @Get('admin/customers/totals')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: Count and totals of the customers that the same search and filters find' })
  adminCustomerTotals(@Query() query: CustomerQueryDto) {
    return this.customersService.adminCustomerTotals(query);
  }

  @Get('admin/customers/choices')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: Every value of a choice column of the customers table, with how many customers have it' })
  adminCustomerChoices(@Query('column') column: string) {
    return this.customersService.adminCustomerChoices(column ?? '');
  }

  @Get('admin/customers/summary')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: Numbers for the cards above the customers table' })
  adminCustomerSummary(@Query() query: CustomerQueryDto) {
    return this.customersService.adminCustomerSummary(query);
  }

  @Get('admin/customers/:id/history')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: Get customer 360 cross-branch buying and scheme history' })
  getCustomerHistory(@Param('id') id: string, @Query('branchId') branchId?: string) {
    return this.customersService.getCustomerCrossBranchHistory(id, branchId);
  }

  @Patch('admin/customers/:id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Super Admin / Admin: Update customer details or status' })
  updateCustomer(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateCustomerByAdminDto,
  ) {
    return this.customersService.updateCustomerByAdmin(req.user, id, dto);
  }
}
