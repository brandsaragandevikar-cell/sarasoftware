import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString } from 'class-validator';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuthenticatedUser } from '../common/interfaces/jwt.interface';
import { BillPriceReportService } from './bill-price-report.service';
import { CreatePricingRuleDto, DecisionDto, StopRuleDto } from './dto/pricing-rule.dto';
import { PriceSetupService } from './price-setup.service';
import { PricingRulesService } from './pricing-rules.service';
import { ProductPriceHistoryService } from './product-price-history.service';

interface RequestWithUser {
  user: AuthenticatedUser;
}

export class ApplyPriceSetupDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5000)
  @IsString({ each: true })
  product_ids!: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
/** "2026-12-18" as the start of that day in India. */
function indianDay(value: string | undefined, fallback: Date): Date {
  if (!value) return fallback;
  const date = new Date(`${value}T00:00:00+05:30`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime())) throw new BadRequestException('Dates must be written as YYYY-MM-DD.');
  return date;
}

@ApiTags('Pricing Rules')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Controller('api/pricing')
export class PricingRulesController {
  constructor(
    private readonly rules: PricingRulesService,
    private readonly history: ProductPriceHistoryService,
    private readonly setup: PriceSetupService,
    private readonly bills: BillPriceReportService,
  ) {}

  @Get('rules')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Making charge, discount and GST rules, newest first' })
  listRules() {
    return this.rules.list();
  }

  @Post('rules')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Ask for a new rule. It starts only after another person approves it' })
  requestRule(@Body() dto: CreatePricingRuleDto, @Request() req: RequestWithUser) {
    return this.rules.request(dto, req.user);
  }

  @Post('rules/:id/stop')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Ask to stop a rule. Another person must approve' })
  stopRule(@Param('id') id: string, @Body() dto: StopRuleDto, @Request() req: RequestWithUser) {
    return this.rules.requestStop(id, req.user, dto.reason);
  }

  @Post('rules/:id/approve')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Approve a rule or a request to stop it (never your own request)' })
  approveRule(@Param('id') id: string, @Body() dto: DecisionDto, @Request() req: RequestWithUser) {
    return this.rules.approve(id, req.user, dto.note);
  }

  @Post('rules/:id/reject')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRICE_MANAGER, Role.MANAGER)
  @ApiOperation({ summary: 'Reject a request, or withdraw your own' })
  rejectRule(@Param('id') id: string, @Body() dto: DecisionDto, @Request() req: RequestWithUser) {
    return this.rules.reject(id, req.user, dto.note);
  }

  @Get('products/:id/history')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER, Role.PRICE_MANAGER, Role.PRODUCT_MANAGER)
  @ApiOperation({ summary: 'Price changes of a product, with the lowest and highest price of the last 7 days' })
  productHistory(@Param('id') id: string) {
    return this.history.history(id);
  }

  @Get('setup-report')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Products without price details, and what the ERP sheet would give them. Changes nothing' })
  setupReport() {
    return this.setup.report();
  }

  @Post('setup-apply')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Save the price details of the chosen products' })
  setupApply(@Body() dto: ApplyPriceSetupDto, @Request() req: RequestWithUser) {
    return this.setup.apply([...new Set(dto.product_ids)], req.user);
  }

  @Post('setup-undo/:batchId')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.SUPER_ADMIN, Role.ADMIN)
  @ApiOperation({ summary: 'Remove the price details one run added' })
  setupUndo(@Param('batchId') batchId: string, @Request() req: RequestWithUser) {
    return this.setup.undo(batchId, req.user);
  }

  @Get('bill-report')
  @Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
  @ApiOperation({ summary: 'Finished bills whose price differs from the calculated price (last 30 days by default)' })
  billReport(@Request() req: RequestWithUser, @Query('from') from?: string, @Query('to') to?: string) {
    const now = new Date();
    const end = to ? new Date(indianDay(to, now).getTime() + DAY_MS) : now;
    return this.bills.report(req.user, indianDay(from, new Date(end.getTime() - 30 * DAY_MS)), end);
  }
}
