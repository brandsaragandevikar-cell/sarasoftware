import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BlogAddressQuery, CreateWebsiteInquiryDto, PublicBlogQuery } from './dto/website-content.dto';
import { WebsiteContentService } from './website-content.service';
import { WebsiteInquiriesService } from './website-inquiries.service';

/** Read-only content for the public website, plus the inquiry intake used by the website server. */
@ApiTags('Public Website')
@Controller('api/website')
export class WebsitePublicController {
  constructor(
    private readonly content: WebsiteContentService,
    private readonly inquiries: WebsiteInquiriesService,
  ) {}

  @Get('content')
  @ApiOperation({ summary: 'Settings, top bar, banners, offers, testimonials and FAQs (active, in-date items only)' })
  getContent() {
    return this.content.publicContent();
  }

  @Get('pages/:slug')
  @ApiOperation({ summary: 'An active content page (about, privacy-policy, terms, ...)' })
  getPage(@Param('slug') slug: string) {
    return this.content.publicPage(slug);
  }

  @Get('blog')
  @ApiOperation({ summary: 'Published blog articles (newest first)' })
  getBlog(@Query() query: PublicBlogQuery) {
    return this.content.publicBlog(query);
  }

  @Get('blog/:slug')
  @ApiOperation({ summary: 'A published blog article' })
  getBlogPost(@Param('slug') slug: string) {
    return this.content.publicBlogPost(slug);
  }

  @Get('blog-categories')
  @ApiOperation({ summary: 'Blog categories with at least one published article' })
  getBlogCategories() {
    return this.content.publicBlogCategories();
  }

  @Get('blog-address')
  @ApiOperation({ summary: 'The article that had this address before, here or on the old website' })
  getBlogAddress(@Query() query: BlogAddressQuery) {
    return this.content.articleOfOldAddress(query.path);
  }

  @Get('gallery')
  @ApiOperation({ summary: 'Active gallery photos and videos' })
  getGallery() {
    return this.content.publicGallery();
  }

  @Post('inquiries')
  @HttpCode(201)
  @ApiHeader({ name: 'x-website-key', required: false, description: 'Required when WEBSITE_API_KEY is set on the backend' })
  @ApiOperation({ summary: 'Save a form submitted on the website (called by the website server)' })
  createInquiry(@Headers('x-website-key') key: string | undefined, @Body() dto: CreateWebsiteInquiryDto) {
    this.inquiries.assertWebsiteKey(key);
    return this.inquiries.create(dto);
  }
}
