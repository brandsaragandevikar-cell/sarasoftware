import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import {
  ToggleSpecialPermissionDto,
  UpdateUserDto,
  UpdateUserStatusDto,
  UserQueryDto,
} from './dto/update-user.dto';

@ApiTags('Admin Users & Staff')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN)
@Controller('api/admin/users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List all staff users with branch assignments and role filters' })
  listUsers(@Request() req: any, @Query() query: UserQueryDto) {
    return this.usersService.listStaffUsers(req.user, query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get staff user details, branch assignments, and transfer history' })
  getUser(@Param('id') id: string) {
    return this.usersService.getStaffUserById(id);
  }

  @Get(':id/lifecycle-history')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Super Admin only: View employee branch stints and leave/rejoin audit history',
  })
  getLifecycleHistory(@Param('id') id: string) {
    return this.usersService.getStaffLifecycleHistory(id);
  }

  @Post()
  @ApiOperation({
    summary:
      'Create staff member with branch assignment or Customer account (Super Admin creates Admins; Admin creates Manager/Sales/Cashier/Customer)',
  })
  @ApiResponse({ status: 201, description: 'Person account created successfully' })
  createPerson(@Request() req: any, @Body() dto: CreateUserDto) {
    return this.usersService.createPersonByAdmin(req.user, dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update staff user profile, role, password, or branch assignment' })
  updateUser(@Request() req: any, @Param('id') id: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateStaffUser(req.user, id, dto);
  }

  @Patch(':id/status')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({
    summary:
      'Super Admin only: Stop leaving employee (revoke login, rights & active branch access) or reactivate returning employee',
  })
  updateStatus(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.usersService.updateStaffStatus(req.user, id, dto);
  }

  @Patch(':id/special-permission')
  @Roles(Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Super Admin only: Toggle temporary Special-Day Billing permission for a Sales Executive' })
  toggleSpecialPermission(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: ToggleSpecialPermissionDto,
  ) {
    return this.usersService.toggleSpecialPermission(req.user, id, dto);
  }
}
