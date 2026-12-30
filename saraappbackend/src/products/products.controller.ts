import { SoldOutDisplay } from '@prisma/client';
import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Body,
  Param,
  Delete,
  HttpCode,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  Request,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ProductsService } from './products.service';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiResponse, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role, Status } from '@prisma/client';
import { CreateProductDto } from './dto/create-product.dto';
import { CreateProductsBulkDto } from './dto/create-products-bulk.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductQueryDto } from './dto/product-query.dto';
import { productFacts } from '../search/product-facts.util';

@ApiTags('Admin Products')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.SUPER_ADMIN, Role.ADMIN, Role.PRODUCT_MANAGER)
@Controller('api/admin/products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a new product with components and images' })
  @ApiResponse({ status: 201, description: 'Product created successfully' })
  create(@Body() createProductDto: CreateProductDto) {
    return this.productsService.create(createProductDto);
  }

  @Post('bulk')
  @ApiOperation({ summary: 'Create several products together: all of them are saved, or none' })
  @ApiResponse({ status: 201, description: 'All products created' })
  @ApiResponse({ status: 400, description: 'Nothing saved; "rows" lists what is wrong in which row' })
  createMany(@Body() dto: CreateProductsBulkDto) {
    return this.productsService.createMany(dto.products);
  }

  @Post('upload-image')
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a product image directly' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description: 'Image file',
        },
      },
    },
  })
  async uploadImage(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.productsService.uploadImage(file);
  }

  @Post('image-from-url')
  @ApiOperation({ summary: 'Copy a photo from a web address into our own image storage; answers with the link to save on the product' })
  @ApiBody({ schema: { type: 'object', properties: { url: { type: 'string', example: 'https://example.com/ring.jpg' } } } })
  imageFromUrl(@Body('url') url: string) {
    return this.productsService.imageFromUrl(url);
  }

  @Patch('bulk-update')
  @ApiOperation({ summary: 'Bulk update products (e.g. change category/collection)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productIds: { type: 'array', items: { type: 'string' } },
        category_id: { type: 'string', nullable: true },
        collection_id: { type: 'string', nullable: true },
      },
    },
  })
  async bulkUpdate(
    @Body('productIds') productIds: string[],
    @Body('category_id') category_id?: string | null,
    @Body('collection_id') collection_id?: string | null,
  ) {
    if (!productIds || productIds.length === 0) {
      throw new BadRequestException('No product IDs provided');
    }
    return this.productsService.bulkUpdate(productIds, { category_id, collection_id });
  }

  // One request for all of them: the server finishes the work, also when the CMS page is closed
  @Post('bulk-delete')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hard delete many products and their related data: all of them, or none' })
  @ApiBody({ schema: { type: 'object', properties: { productIds: { type: 'array', items: { type: 'string' } } } } })
  removeMany(@Body('productIds') productIds: unknown) {
    if (!Array.isArray(productIds) || productIds.length === 0 || !productIds.every((id) => typeof id === 'string')) {
      throw new BadRequestException('No product IDs provided');
    }
    return this.productsService.removeMany(productIds);
  }

  @Patch('website-listing')
  @ApiOperation({ summary: 'Show or hide many products on the website and app, and set their sold-out rule' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        productIds: { type: 'array', items: { type: 'string' } },
        on_website_app: { type: 'boolean' },
        sold_out_display: { type: 'string', enum: ['SHOW_UNAVAILABLE', 'HIDE'], nullable: true },
      },
    },
  })
  async setWebsiteListing(
    @Body('productIds') productIds: string[],
    @Body('on_website_app') onWebsiteApp?: boolean,
    @Body('sold_out_display') soldOutDisplay?: SoldOutDisplay | null,
  ) {
    if (!Array.isArray(productIds) || productIds.length === 0) {
      throw new BadRequestException('No product IDs provided');
    }
    if (soldOutDisplay !== undefined && soldOutDisplay !== null && !Object.values(SoldOutDisplay).includes(soldOutDisplay)) {
      throw new BadRequestException('sold_out_display must be SHOW_UNAVAILABLE or HIDE');
    }
    return this.productsService.setWebsiteListing(productIds, {
      on_website_app: onWebsiteApp,
      sold_out_display: soldOutDisplay,
    });
  }

  @Get('catalog-queue')
  @ApiOperation({ summary: 'List barcode-tagged products awaiting Product Manager enrichment' })
  getCatalogQueue(@Query('filter') filter?: 'PENDING' | 'READY' | 'ALL') {
    return this.productsService.getCatalogEnrichmentQueue(filter || 'PENDING');
  }

  @Get()
  @ApiOperation({ summary: 'Get all products with pagination and filters (Admin)' })
  async findAll(@Query() query: ProductQueryDto) {
    const { data, meta } = await this.productsService.findAll(query);
    // Metal, purity and weights as the search and the product page see them, for the columns of the CMS table
    return { data: data.map((p) => ({ ...p, facts: productFacts(p) })), meta };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a product by ID' })
  async findOne(@Param('id') id: string) {
    const product = await this.productsService.findOne(id);
    // Metal and purity as the website sees them, also for a product without price details (Edit Product)
    return { ...product, facts: productFacts(product) };
  }

  @Get(':id/price-breakup')
  @ApiOperation({ summary: 'Get live calculated price breakup for product' })
  getPriceBreakup(@Param('id') id: string) {
    return this.productsService.getPriceBreakup(id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update product details' })
  updatePut(
    @Request() req: { user: { userId: string; role: string } },
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    return this.productsService.update(id, updateProductDto, req.user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Partially update product details' })
  updatePatch(
    @Request() req: { user: { userId: string; role: string } },
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
  ) {
    return this.productsService.update(id, updateProductDto, req.user);
  }

  @Post(':id/publish-catalog')
  @ApiOperation({ summary: 'Publish enriched product ACTIVE and approve linked barcoded pieces for dispatch' })
  publishCatalog(
    @Request() req: { user: { userId: string; role: string } },
    @Param('id') id: string,
    @Body('apply_to_sibling_pieces') applyToSiblingPieces?: boolean,
  ) {
    return this.productsService.publishForDispatch(id, req.user, {
      applyToSiblingPieces: Boolean(applyToSiblingPieces),
    });
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Hard delete a product and its related data' })
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }

  @Get(':id/availability')
  @ApiOperation({ summary: 'Get branch-wise stock availability for a product' })
  getAvailability(@Param('id') id: string) {
    return this.productsService.getBranchAvailability(id);
  }

  @Put(':id/branches/:branchId')
  @ApiOperation({ summary: 'Set stock quantity and status for a branch' })
  setAvailability(
    @Param('id') id: string,
    @Param('branchId') branchId: string,
    @Body('stock_quantity') stockQuantity: number,
    @Body('status') status?: Status,
  ) {
    return this.productsService.setBranchAvailability(id, branchId, stockQuantity, status);
  }
}
