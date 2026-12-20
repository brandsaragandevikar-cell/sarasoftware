import { Controller, Get, HttpCode, HttpStatus, Post, Body, Param, Put, UseGuards, Request } from '@nestjs/common';
import { DecisionDto } from '../pricing-engine/dto/pricing-rule.dto';
import { RequestRateChangeDto } from './dto/rate-change.dto';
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

  @Get('versions')
  @ApiOperation({ summary: 'Rate changes waiting for approval or their start time, and the latest decided ones' })
  listVersions() {
    return this.ratesService.listVersions();
  }

  @Post('versions')
  @Roles(Role.SUPER_ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'New rates, now or later. A change above 3% waits for approval' })
  requestChange(@Body() dto: RequestRateChangeDto, @Request() req: RequestWithUser) {
    return this.ratesService.requestChange(dto, req.user.userId);
  }

  @Post('versions/preview')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'What new rates would do to product prices. Saves nothing' })
  previewChange(@Body() dto: RequestRateChangeDto) {
    return this.ratesService.previewChange(dto);
  }

  @Post('versions/:batchId/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Approve a rate change (never your own request)' })
  approve(@Param('batchId') batchId: string, @Body() dto: DecisionDto, @Request() req: RequestWithUser) {
    return this.ratesService.approveBatch(batchId, req.user, dto.note);
  }

  @Post('versions/:batchId/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Reject a rate change, or withdraw your own' })
  reject(@Param('batchId') batchId: string, @Body() dto: DecisionDto, @Request() req: RequestWithUser) {
    return this.ratesService.rejectBatch(batchId, req.user, dto.note);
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
