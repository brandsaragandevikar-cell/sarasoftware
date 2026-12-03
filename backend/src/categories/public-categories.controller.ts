import { Controller, Get, Param } from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Status } from '@prisma/client';

@ApiTags('Public Categories')
@Controller('api/categories')
export class PublicCategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  @ApiOperation({ summary: 'Get active categories for mobile and public catalogue' })
  @ApiResponse({ status: 200, description: 'List of active categories' })
  findAll() {
    return this.categoriesService.findAll(Status.ACTIVE);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get category detail by slug' })
  @ApiResponse({ status: 200, description: 'Category details' })
  findBySlug(@Param('slug') slug: string) {
    return this.categoriesService.findBySlug(slug);
  }
}
