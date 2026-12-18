import { Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SearchProductsQueryDto, SuggestQueryDto } from './dto/search-query.dto';
import { SearchIndexService } from './search-index.service';
import { SearchRateLimitGuard } from './search-rate-limit.guard';
import { SearchService } from './search.service';

@ApiTags('Public Search')
@UseGuards(SearchRateLimitGuard)
@Controller('api/search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('products')
  @ApiOperation({ summary: 'Search products with filters, filter counts, sorting and pages' })
  products(@Query() query: SearchProductsQueryDto) {
    return this.search.searchProducts(query);
  }

  @Get('suggest')
  @ApiOperation({ summary: 'Suggestions while typing: products and categories' })
  suggest(@Query() query: SuggestQueryDto) {
    return this.search.suggest(query.q);
  }
}

@ApiTags('Admin Search')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRODUCT_MANAGER)
@Controller('api/admin/search')
export class SearchAdminController {
  constructor(private readonly index: SearchIndexService) {}

  @Get('status')
  @ApiOperation({ summary: 'Search engine in use, indexed products, waiting and failed changes' })
  status() {
    return this.index.status();
  }

  @Post('reindex')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rebuild the whole search index (safe to repeat, no downtime)' })
  reindex() {
    return this.index.reindex();
  }

  @Post('retry-failed')
  @HttpCode(200)
  @ApiOperation({ summary: 'Try failed index changes again' })
  retryFailed() {
    return this.index.retryFailed();
  }
}
