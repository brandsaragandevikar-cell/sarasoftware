import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { BranchesService } from './branches.service';
import { CreateBranchDto } from './dto/create-branch.dto';
import { UpdateBranchDto } from './dto/update-branch.dto';
import { AssignEmployeeDto, TransferEmployeeDto } from './dto/staff-assignment.dto';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@ApiTags('Admin Branches')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
@Controller('api/admin/branches')
export class BranchesController {
  constructor(private readonly branchesService: BranchesService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Add a new showroom / store branch dynamically' })
  @ApiResponse({ status: 201, description: 'Branch added successfully' })
  create(@Body() createBranchDto: CreateBranchDto) {
    return this.branchesService.create(createBranchDto);
  }

  @Get()
  @ApiOperation({ summary: 'List all branches for management' })
  findAll() {
    return this.branchesService.findAll();
  }

  @Get('available-staff')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'List all staff users eligible for branch assignment' })
  getAvailableStaff() {
    return this.branchesService.getAvailableStaff();
  }

  @Get('transfer-history')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @ApiOperation({ summary: 'View permanent employee branch transfer history' })
  getTransferHistory(@Request() req: any, @Query('employeeId') employeeId?: string) {
    return this.branchesService.getTransferHistory(employeeId, req.user);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get branch detail by ID' })
  findOne(@Param('id') id: string) {
    return this.branchesService.findOne(id);
  }

  @Get(':id/staff')
  @ApiOperation({ summary: 'Get branch staff roster grouped by Sales, Cashier, Manager' })
  getBranchStaffRoster(@Request() req: any, @Param('id') id: string) {
    return this.branchesService.getBranchStaffRoster(id, req.user);
  }

  @Put(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Update branch information' })
  update(@Param('id') id: string, @Body() updateBranchDto: UpdateBranchDto) {
    return this.branchesService.update(id, updateBranchDto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Deactivate a branch without deleting historical records' })
  remove(@Param('id') id: string) {
    return this.branchesService.remove(id);
  }

  @Post('assign-employee')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Assign an employee to a branch and role' })
  assignEmployee(@Request() req: any, @Body() dto: AssignEmployeeDto) {
    return this.branchesService.assignEmployee(req.user, dto);
  }

  @Post('transfer-employee')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Transfer employee between branches with effective date & reason' })
  transferEmployee(@Request() req: any, @Body() dto: TransferEmployeeDto) {
    return this.branchesService.transferEmployee(req.user, dto);
  }
}
