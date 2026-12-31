import { Controller, Get, Query, Request, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { DashboardService } from './dashboard.service';
import { OverviewQueryDto, SalesQueryDto } from './dto/dashboard-query.dto';

/** The Dashboard of the CMS. It only reads. Rules: docs/15-dashboard/design.md */
@ApiTags('Dashboard')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.SUPERVISOR, Role.MANAGER)
@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Sales, customers, stock, Gold SIP and alerts of the branches this person may see' })
  overview(@Request() req: any, @Query() query: OverviewQueryDto) {
    return this.dashboard.overview(req.user, query.days);
  }

  @Get('sales')
  @ApiOperation({ summary: 'Points of the sales chart: days (1M), weeks (3M) or months (6M, 1Y)' })
  sales(@Request() req: any, @Query() query: SalesQueryDto) {
    return this.dashboard.sales(req.user, query.range);
  }
}
