import { Controller, Get, Param, Query } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ProductQueryDto } from './dto/product-query.dto';

@ApiTags('Public Catalogue')
@Controller('api/products')
export class PublicProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Get products catalogue with search, filter, and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated catalogue product list' })
  findAll(@Query() query: ProductQueryDto) {
    return this.productsService.findAll(query, { publicOnly: true });
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get product details by slug or ID' })
  @ApiResponse({ status: 200, description: 'Product detail with components and images' })
  findByIdOrSlug(@Param('idOrSlug') idOrSlug: string) {
    return this.productsService.findByIdOrSlug(idOrSlug, { publicOnly: true });
  }

  @Get(':id/price-breakup')
  @ApiOperation({ summary: 'Get live calculated price breakup for product' })
  @ApiResponse({ status: 200, description: 'Gold, Diamond, Making, Stone, GST breakup' })
  getPriceBreakup(@Param('id') id: string) {
    return this.productsService.getPriceBreakup(id);
  }

  @Get(':id/availability')
  @ApiOperation({ summary: 'Get store branch availability for a product' })
  @ApiResponse({ status: 200, description: 'List of branches and stock status' })
  getAvailability(@Param('id') id: string) {
    return this.productsService.getBranchAvailability(id);
  }

  @Get(':idOrSlug/recommendations')
  @ApiOperation({ summary: 'Get product recommendations (You May Also Like)' })
  @ApiResponse({ status: 200, description: 'List of recommended products based on configurable rules and fallbacks' })
  getRecommendations(@Param('idOrSlug') idOrSlug: string) {
    return this.productsService.getRecommendations(idOrSlug);
  }
}
