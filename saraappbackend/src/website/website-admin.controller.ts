import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { memoryStorage } from 'multer';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { BulkBlogPostDto, ListWebsiteInquiriesQuery, PreviewBlogPostDto, UpdateWebsiteInquiryDto } from './dto/website-content.dto';
import { WEBSITE_RESOURCES, WebsiteContentService } from './website-content.service';
import { WebsiteInquiriesService } from './website-inquiries.service';
import { IllustrativeGoldRatesService } from './illustrative-gold-rates.service';
import { WEBSITE_UPLOAD_MAX_BYTES, WebsiteMediaService } from './website-media.service';

const CONTENT_ROLES = [Role.SUPER_ADMIN, Role.ADMIN, Role.PRODUCT_MANAGER];
const INQUIRY_ROLES = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.PRODUCT_MANAGER];

/**
 * CMS > Website. Specific routes (settings, inquiries, upload-image) are declared before the
 * generic `:resource` routes so they are matched first.
 */
@ApiTags('Admin Website')
@ApiBearerAuth()
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(...CONTENT_ROLES)
@Controller('api/admin/website')
export class WebsiteAdminController {
  constructor(
    private readonly content: WebsiteContentService,
    private readonly inquiries: WebsiteInquiriesService,
    private readonly media: WebsiteMediaService,
    private readonly goldRates: IllustrativeGoldRatesService,
  ) {}

  /* ---------- settings ---------- */

  @Get('settings')
  @ApiOperation({ summary: 'Website settings (tagline, phone, WhatsApp, email, social links)' })
  getSettings() {
    return this.content.getSettings();
  }

  @Put('settings')
  @ApiOperation({ summary: 'Update website settings' })
  updateSettings(@Body() body: Record<string, unknown>) {
    return this.content.updateSettings(body);
  }

  /* ---------- illustrative gold rate table (Suvarna Samruddhi) ---------- */

  @Get('illustrative-gold-rates')
  @ApiOperation({ summary: '22K rate per gram for scheme months 1-10 shown in the Illustrative Gold Accumulation table' })
  getIllustrativeGoldRates() {
    return this.goldRates.list();
  }

  @Put('illustrative-gold-rates')
  @ApiOperation({ summary: 'Update all 10 monthly 22K rates (per gram)' })
  updateIllustrativeGoldRates(@Body() body: Record<string, unknown>) {
    return this.goldRates.update(body);
  }

  /* ---------- inquiries ---------- */

  @Get('inquiries')
  @Roles(...INQUIRY_ROLES)
  @ApiOperation({ summary: 'Forms submitted on the website (newest first)' })
  listInquiries(@Query() query: ListWebsiteInquiriesQuery) {
    return this.inquiries.list(query);
  }

  @Patch('inquiries/:id')
  @Roles(...INQUIRY_ROLES)
  @ApiOperation({ summary: 'Change inquiry status or add staff notes' })
  updateInquiry(@Param('id') id: string, @Body() dto: UpdateWebsiteInquiryDto) {
    return this.inquiries.update(id, dto);
  }

  /* ---------- images ---------- */

  @Post('upload-image')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: WEBSITE_UPLOAD_MAX_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload a website image (JPG/PNG/WebP, max 8 MB); returns its URL' })
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.media.saveImage(file);
  }

  /* ---------- blog ---------- */

  @Post('blog/preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'The cleaned article as the website would show it; nothing is saved' })
  previewArticle(@Body() dto: PreviewBlogPostDto) {
    return this.content.previewArticle(dto);
  }

  @Patch('blog')
  @ApiOperation({ summary: 'Give several articles the same state and/or publish date' })
  updateArticles(@Body() dto: BulkBlogPostDto) {
    return this.content.updateArticles(dto);
  }

  /* ---------- content types ---------- */

  @Get(':resource')
  @ApiParam({ name: 'resource', enum: Object.keys(WEBSITE_RESOURCES) })
  @ApiQuery({ name: 'brief', required: false, description: '1 = without long texts' })
  @ApiOperation({ summary: 'List items of a content type (all statuses)' })
  list(@Param('resource') resource: string, @Query('brief') brief?: string) {
    return this.content.list(resource, brief === '1');
  }

  @Get(':resource/:id')
  @ApiParam({ name: 'resource', enum: Object.keys(WEBSITE_RESOURCES) })
  findOne(@Param('resource') resource: string, @Param('id') id: string) {
    return this.content.findOne(resource, id);
  }

  @Post(':resource')
  @ApiParam({ name: 'resource', enum: Object.keys(WEBSITE_RESOURCES) })
  @ApiOperation({ summary: 'Create an item' })
  create(@Param('resource') resource: string, @Body() body: Record<string, unknown>) {
    return this.content.create(resource, body);
  }

  @Put(':resource/:id')
  @ApiParam({ name: 'resource', enum: Object.keys(WEBSITE_RESOURCES) })
  @ApiOperation({ summary: 'Update an item (send only the fields to change)' })
  update(@Param('resource') resource: string, @Param('id') id: string, @Body() body: Record<string, unknown>) {
    return this.content.update(resource, id, body);
  }

  @Delete(':resource/:id')
  @ApiParam({ name: 'resource', enum: Object.keys(WEBSITE_RESOURCES) })
  @ApiOperation({ summary: 'Delete an item permanently' })
  remove(@Param('resource') resource: string, @Param('id') id: string) {
    return this.content.remove(resource, id);
  }
}
