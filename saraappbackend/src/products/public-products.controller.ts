import { Controller, Get, Param, Query } from '@nestjs/common';
import { ProductsService } from './products.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ProductQueryDto } from './dto/product-query.dto';
import { toPublicProduct } from './public-product.util';

@ApiTags('Public Catalogue')
@Controller('api/products')
export class PublicProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Get()
  @ApiOperation({ summary: 'Get products catalogue with search, filter, and pagination' })
  @ApiResponse({ status: 200, description: 'Paginated catalogue product list' })
  async findAll(@Query() query: ProductQueryDto) {
    const { data, meta } = await this.productsService.findAll(query, { publicOnly: true });
    return { data: data.map(toPublicProduct), meta };
  }

  @Get(':idOrSlug')
  @ApiOperation({ summary: 'Get product details by slug or ID' })
  @ApiResponse({ status: 200, description: 'Product detail with components and images' })
  async findByIdOrSlug(@Param('idOrSlug') idOrSlug: string) {
    return toPublicProduct(await this.productsService.findByIdOrSlug(idOrSlug, { publicOnly: true }));
  }

  @Get(':id/price-breakup')
  @ApiOperation({ summary: 'Get live calculated price breakup for product' })
  @ApiResponse({ status: 200, description: 'Gold, Diamond, Making, Stone, GST breakup' })
  getPriceBreakup(@Param('id') id: string) {
    return this.productsService.getPriceBreakup(id, { publicOnly: true });
  }

  @Get(':id/availability')
  @ApiOperation({ summary: 'Get store branch availability for a product' })
  @ApiResponse({ status: 200, description: 'List of branches and stock status' })
  async getAvailability(@Param('id') id: string) {
    const product = await this.productsService.findByIdOrSlug(id, { publicOnly: true });
    return this.productsService.getBranchAvailability(product.id);
  }

  @Get(':idOrSlug/recommendations')
  @ApiOperation({ summary: 'Get product recommendations (You May Also Like)' })
  @ApiResponse({ status: 200, description: 'List of recommended products based on configurable rules and fallbacks' })
  async getRecommendations(@Param('idOrSlug') idOrSlug: string) {
    const products = await this.productsService.getRecommendations(idOrSlug, { publicOnly: true });
    return products.map((p) => toPublicProduct(p as object));
  }

  @Get(':idOrSlug/recommendation-sections')
  @ApiOperation({ summary: 'Product page sections: similar products, frequently bought together, you may also like' })
  async getRecommendationSections(@Param('idOrSlug') idOrSlug: string) {
    const sections = await this.productsService.getRecommendationSections(idOrSlug);
    const safe = (list: object[]) => list.map(toPublicProduct);
    return {
      similar: safe(sections.similar),
      bought_together: safe(sections.bought_together),
      also_like: safe(sections.also_like),
    };
  }
}
