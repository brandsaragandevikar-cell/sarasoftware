import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SoldOutDisplay } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Status, WebsiteBlogFormat, WebsiteInquiryStatus } from '@prisma/client';

/** A site path ("/offers") or an http(s) URL. Blocks javascript:, data: and other schemes. */
export const SAFE_LINK = /^(\/(?!\/)|https?:\/\/)[^\s<>"']*$/i;
const SAFE_LINK_MESSAGE = 'must start with "/" (a page on this site) or "https://"';
/** YYYY-MM-DD */
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** An earlier address of an article, here or on the old website: "/blog/x", "/blogs/X", "/blogs?journal_blog_post_id=5" */
const OLD_BLOG_ADDRESS = /^\/blogs?[/?][^\s<>"']+$/;

const trim = () => Transform(({ value }) => (typeof value === 'string' ? value.trim() : value));
/** Empty strings become null so optional fields can be cleared from the CMS. */
const emptyToNull = () =>
  Transform(({ value }) => (typeof value === 'string' ? (value.trim() === '' ? null : value.trim()) : value));

class Schedulable {
  @ApiPropertyOptional({ example: '2026-12-01', description: 'Show from this date (inclusive)' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(DATE_ONLY, { message: 'start_date must be YYYY-MM-DD' })
  start_date?: string | null;

  @ApiPropertyOptional({ example: '2026-12-31', description: 'Show until this date (inclusive)' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(DATE_ONLY, { message: 'end_date must be YYYY-MM-DD' })
  end_date?: string | null;
}

class Ordered extends Schedulable {
  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100000)
  sort_order?: number;

  @ApiPropertyOptional({ enum: Status, default: Status.ACTIVE })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

/* ---------------- Top bar ---------------- */
export class WebsiteAnnouncementDto extends Ordered {
  @ApiProperty({ example: 'Festive offer: 0% making charges on gold coins' })
  @trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  message: string;

  @ApiPropertyOptional({ example: '/offers' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `link ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  link?: string | null;
}

/* ---------------- Banners ---------------- */
export class WebsiteBannerDto extends Ordered {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(160) title: string;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(300) subtitle?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(60) eyebrow?: string | null;

  @ApiProperty({ example: '/uploads/website/hero.jpg' })
  @trim()
  @Matches(SAFE_LINK, { message: `image_desktop ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  image_desktop: string;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `image_mobile ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  image_mobile?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(200) alt_text?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `link ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  link?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(40) button_text?: string | null;

  @ApiPropertyOptional({ default: 'HOME_HERO', example: 'HOME_HERO' })
  @IsOptional()
  @Matches(/^[A-Z0-9_]{2,40}$/, { message: 'position must be UPPER_CASE (e.g. HOME_HERO)' })
  position?: string;
}

/* ---------------- Offers & schemes ---------------- */
export class WebsiteOfferDto extends Ordered {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(160) title: string;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(600) description?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `image_url ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  image_url?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(200) alt_text?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `link ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  link?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(1000) terms?: string | null;
}

/* ---------------- Testimonials ---------------- */
export class WebsiteTestimonialDto {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(80) customer_name: string;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(60) city?: string | null;

  @ApiPropertyOptional({ minimum: 1, maximum: 5 })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number | null;

  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(1000) message: string;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `image_url ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  image_url?: string | null;

  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort_order?: number;
  @ApiPropertyOptional({ enum: Status }) @IsOptional() @IsEnum(Status) status?: Status;
}

/* ---------------- FAQs ---------------- */
export class WebsiteFaqDto {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(300) question: string;
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(3000) answer: string;
  @ApiPropertyOptional({ example: 'Pricing' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(60) category?: string | null;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort_order?: number;
  @ApiPropertyOptional({ enum: Status }) @IsOptional() @IsEnum(Status) status?: Status;
}

/* ---------------- Pages ---------------- */
export class WebsitePageDto {
  @ApiProperty({ example: 'about' })
  @trim()
  @Matches(SLUG, { message: 'slug may contain lowercase letters, numbers and dashes only' })
  @MaxLength(80)
  slug: string;

  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(160) title: string;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(300) description?: string | null;

  @ApiProperty({ description: 'Plain text. Blank line = new paragraph; a line starting with "## " = heading.' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50000)
  content: string;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(160) seo_title?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(300) seo_description?: string | null;
  @ApiPropertyOptional({ enum: Status }) @IsOptional() @IsEnum(Status) status?: Status;
}

/* ---------------- Blog ---------------- */
export class WebsiteBlogPostDto {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(200) title: string;

  @ApiPropertyOptional({ description: 'Generated from the title when empty' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SLUG, { message: 'slug may contain lowercase letters, numbers and dashes only' })
  @MaxLength(120)
  slug?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(500) excerpt?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `cover_image ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  cover_image?: string | null;

  @ApiPropertyOptional({ description: 'Wide picture at the top of the article; without it the cover image is shown' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SAFE_LINK, { message: `banner_image ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  banner_image?: string | null;

  @ApiProperty({ description: 'RICH and HTML are cleaned before they are saved' }) @IsString() @IsNotEmpty() @MaxLength(200000) content: string;

  @ApiPropertyOptional({ enum: WebsiteBlogFormat, default: WebsiteBlogFormat.TEXT, description: 'Plain text, visual editor, or own HTML and CSS' })
  @IsOptional()
  @IsEnum(WebsiteBlogFormat)
  content_format?: WebsiteBlogFormat;

  @ApiPropertyOptional({ description: 'Only for HTML; works only inside this article' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(50000) content_css?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(80) author?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Ids of blog categories' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsUUID(undefined, { each: true })
  category_ids?: string[];

  @ApiPropertyOptional({ description: 'Main search words, for the SEO check in the CMS' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(100) focus_keyword?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Earlier addresses that forward to this article', example: ['/blogs/Gold_and_Silver_Prices'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @Matches(OLD_BLOG_ADDRESS, { each: true, message: 'old_addresses must start with /blog/ or /blogs' })
  @MaxLength(300, { each: true })
  old_addresses?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ example: '2026-12-08', description: 'Publish date (YYYY-MM-DD). Set automatically when first published.' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/, { message: 'published_at must be a date (YYYY-MM-DD)' })
  published_at?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(160) seo_title?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(300) seo_description?: string | null;
  @ApiPropertyOptional({ enum: Status, default: Status.DRAFT }) @IsOptional() @IsEnum(Status) status?: Status;
}

export class WebsiteBlogCategoryDto {
  @ApiProperty() @trim() @IsString() @IsNotEmpty() @MaxLength(100) name: string;

  @ApiPropertyOptional({ description: 'Generated from the name when empty' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(SLUG, { message: 'slug may contain lowercase letters, numbers and dashes only' })
  @MaxLength(120)
  slug?: string | null;

  @ApiPropertyOptional({ description: 'Introduction on the category page' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(500) description?: string | null;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100000) sort_order?: number;
}

/** The same state and/or publish date for several articles. What is left out stays as it is. */
export class BulkBlogPostDto {
  @ApiProperty({ type: [String] }) @IsArray() @ArrayNotEmpty() @IsUUID(undefined, { each: true }) ids: string[];
  @ApiPropertyOptional({ enum: Status }) @IsOptional() @IsEnum(Status) status?: Status;
  @ApiPropertyOptional({ example: '2027-01-05' }) @IsOptional() @Matches(DATE_ONLY, { message: 'published_at must be a date (YYYY-MM-DD)' }) published_at?: string;
}

export class PreviewBlogPostDto {
  @ApiProperty() @IsString() @MaxLength(200000) content: string;
  @ApiProperty({ enum: WebsiteBlogFormat }) @IsEnum(WebsiteBlogFormat) content_format: WebsiteBlogFormat;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(50000) content_css?: string | null;
}

/* ---------------- Gallery ---------------- */
export class WebsiteGalleryItemDto {
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(160) title?: string | null;

  @ApiProperty()
  @trim()
  @Matches(SAFE_LINK, { message: `image_url ${SAFE_LINK_MESSAGE}` })
  @MaxLength(500)
  image_url: string;

  @ApiPropertyOptional({ description: 'Optional YouTube or video link' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^https:\/\/[^\s<>"']+$/i, { message: 'video_url must start with https://' })
  @MaxLength(500)
  video_url?: string | null;

  @ApiPropertyOptional({ example: 'Showroom' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(60) category?: string | null;
  @ApiPropertyOptional({ default: 0 }) @IsOptional() @Type(() => Number) @IsInt() @Min(0) sort_order?: number;
  @ApiPropertyOptional({ enum: Status }) @IsOptional() @IsEnum(Status) status?: Status;
}

/* ---------------- Settings ---------------- */
export class WebsiteSettingsDto {
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(200) tagline?: string | null;
  @ApiPropertyOptional({ example: '+91 99133 87779' }) @emptyToNull() @IsOptional() @IsString() @MaxLength(30) phone_display?: string | null;

  @ApiPropertyOptional({ example: '+919913387779' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^\+?\d{10,15}$/, { message: 'phone_tel must be digits, e.g. +919913387779' })
  phone_tel?: string | null;

  @ApiPropertyOptional({ example: '919913387779' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^\d{10,15}$/, { message: 'whatsapp_number must be digits with country code, e.g. 919913387779' })
  whatsapp_number?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'email must be a valid email address' })
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^https:\/\/(www\.)?instagram\.com\/[^\s<>"']*$/i, { message: 'instagram_url must be an https://instagram.com/... link' })
  instagram_url?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^https:\/\/(www\.|m\.)?facebook\.com\/[^\s<>"']*$/i, { message: 'facebook_url must be an https://facebook.com/... link' })
  facebook_url?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\/[^\s<>"']*$/i, { message: 'youtube_url must be an https://youtube.com/... link' })
  youtube_url?: string | null;

  @ApiPropertyOptional({ enum: SoldOutDisplay, description: 'What customers see for a sold-out product that is on the website: SHOW_UNAVAILABLE or HIDE' })
  @IsOptional()
  @IsEnum(SoldOutDisplay)
  sold_out_display?: SoldOutDisplay;
}

/* ---------------- Inquiries ---------------- */
export const INQUIRY_TYPES = ['contact', 'product-inquiry', 'appointment', 'custom-design', 'callback'] as const;

/** Submitted by the website server (already validated, rate-limited and bot-checked there). */
export class CreateWebsiteInquiryDto {
  @ApiProperty({ enum: INQUIRY_TYPES })
  @IsString()
  @Matches(new RegExp(`^(${INQUIRY_TYPES.join('|')})$`), { message: `type must be one of: ${INQUIRY_TYPES.join(', ')}` })
  type: string;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(80) name?: string | null;

  @ApiPropertyOptional({ example: '9876543210' })
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^[6-9]\d{9}$/, { message: 'phone must be a 10-digit Indian mobile number' })
  phone?: string | null;

  @ApiPropertyOptional()
  @emptyToNull()
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, { message: 'email must be a valid email address' })
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(2000) message?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(120) branch_name?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(160) product_name?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(60) product_sku?: string | null;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(300) source_page?: string | null;

  @ApiPropertyOptional({ description: 'Other form fields (date, time, purpose, budget, ...): flat key/value pairs' })
  @IsOptional()
  @IsObject()
  details?: Record<string, string | number | boolean | null>;

  @ApiPropertyOptional({ description: 'Hashed client IP (never the raw IP)' })
  @emptyToNull()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  ip_hash?: string | null;
}

export class UpdateWebsiteInquiryDto {
  @ApiPropertyOptional({ enum: WebsiteInquiryStatus }) @IsOptional() @IsEnum(WebsiteInquiryStatus) status?: WebsiteInquiryStatus;
  @ApiPropertyOptional() @emptyToNull() @IsOptional() @IsString() @MaxLength(2000) staff_notes?: string | null;
}

export class ListWebsiteInquiriesQuery {
  @ApiPropertyOptional({ enum: WebsiteInquiryStatus }) @IsOptional() @IsEnum(WebsiteInquiryStatus) status?: WebsiteInquiryStatus;

  @ApiPropertyOptional({ enum: INQUIRY_TYPES })
  @IsOptional()
  @Matches(new RegExp(`^(${INQUIRY_TYPES.join('|')})$`))
  type?: string;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) q?: string;
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number;
  @ApiPropertyOptional({ default: 30 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit?: number;
}

export class PublicBlogQuery {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) page?: number;
  @ApiPropertyOptional({ default: 12 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) tag?: string;
  @ApiPropertyOptional({ description: 'Address of a blog category' }) @IsOptional() @Matches(SLUG) @MaxLength(120) category?: string;
}

export class BlogAddressQuery {
  @ApiProperty({ example: '/blogs/Gold_and_Silver_Prices' }) @IsString() @MaxLength(300) path: string;
}
