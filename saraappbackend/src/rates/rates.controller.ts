import { Controller, Get, Post, Body, Param, Put, UseGuards, Request } from '@nestjs/common';
import { RatesService } from './rates.service';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { CreateRateDto } from './dto/create-rate.dto';
import { UpdateRateDto } from './dto/update-rate.dto';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';

interface RequestWithUser {
  user: AuthenticatedUser;
}

@ApiTags('Admin Rates')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
@Controller('api/admin/rates')
export class RatesController {
  constructor(private readonly ratesService: RatesService) {}

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Create a new metal rate (Super Admin / Price Manager / Branch Manager only)' })
  @ApiResponse({ status: 201, description: 'Metal rate created successfully' })
  create(@Body() createRateDto: CreateRateDto, @Request() req: RequestWithUser) {
    return this.ratesService.create(createRateDto, req.user.userId);
  }

  @Get()
  @ApiOperation({ summary: 'Get all active metal rates' })
  findAll() {
    return this.ratesService.findAll();
  }

  @Get('missing')
  @ApiOperation({ summary: 'Purities priced 0 while products are available in them' })
  findMissingPrices() {
    return this.ratesService.findMissingPrices();
  }

  @Get('history')
  @ApiOperation({ summary: 'Get audit history of metal rate revisions' })
  getHistory() {
    return this.ratesService.getHistory();
  }

  @Put(':id')
  @Roles(Role.SUPER_ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({
    summary: 'Update rate value and trigger product recalculation (Super Admin / Price Manager / Branch Manager only)',
  })
  update(
    @Param('id') id: string,
    @Body() updateRateDto: UpdateRateDto,
    @Request() req: RequestWithUser,
  ) {
    return this.ratesService.updateRate(id, updateRateDto, req.user.userId);
  }
}
