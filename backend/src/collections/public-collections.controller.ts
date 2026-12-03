import { Controller, Get, Param } from '@nestjs/common';
import { CollectionsService } from './collections.service';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Status } from '@prisma/client';

@ApiTags('Public Collections')
@Controller('api/collections')
export class PublicCollectionsController {
  constructor(private readonly collectionsService: CollectionsService) {}

  @Get()
  @ApiOperation({ summary: 'Get active collections for mobile and public catalogue' })
  @ApiResponse({ status: 200, description: 'List of active collections' })
  findAll() {
    return this.collectionsService.findAll(Status.ACTIVE);
  }

  @Get(':slug')
  @ApiOperation({ summary: 'Get collection detail by slug' })
  @ApiResponse({ status: 200, description: 'Collection details' })
  findBySlug(@Param('slug') slug: string) {
    return this.collectionsService.findBySlug(slug);
  }
}
