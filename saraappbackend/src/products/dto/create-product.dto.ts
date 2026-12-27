import { applyDecorators } from '@nestjs/common';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SoldOutDisplay, Status } from '@prisma/client';
import { PRODUCT_TYPES } from '../../search/product-facts.util';
import { CreateProductComponentDto } from './create-component.dto';

export class ProductImageDto {
  @ApiProperty({ example: 'https://example.com/images/ring-front.jpg' })
  @IsString()
  @IsNotEmpty()
  image_url: string;

  @ApiPropertyOptional({ example: 'https://example.com/images/thumb-ring.jpg' })
  @IsOptional()
  @IsString()
  thumbnail_url?: string;

  @ApiPropertyOptional({ example: 'Gold Ring front view' })
  @IsOptional()
  @IsString()
  alt_text?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  sort_order?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  is_primary?: boolean;
}

/** A number of the tag, sent as typed; an empty text removes it */
const TagNumber = (name: string) =>
  applyDecorators(
    ApiPropertyOptional({ example: '2' }),
    IsOptional(),
    IsString(),
    MaxLength(20),
    Matches(/^(\d+(\.\d*)?|\.\d+)?$/, { message: `${name} must be a number` }),
  );

/** Details of the shop's own tag. Kept with the product under the ERP sheet's column names; never shown to customers. */
export class ProductTagDetailsDto {
  @ApiPropertyOptional({ example: 'HN143I' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  huid?: string;

  @ApiPropertyOptional({ example: 'CHAIN-18CT' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  item?: string;

  @ApiPropertyOptional({ example: 'DELICA' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  sub_item?: string;

  @ApiPropertyOptional({ example: '22E' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  size?: string;

  @ApiPropertyOptional({ example: 'P.S.M' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  design_code?: string;

  @ApiPropertyOptional({ example: 'DBG-18CT GOLD' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  counter?: string;

  @ApiPropertyOptional({ example: '2024-09-30' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  tag_date?: string;

  @ApiPropertyOptional({ example: '1204' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  vch_no?: string;

  @ApiPropertyOptional({ example: '2026-04-05' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  vch_date?: string;

  @ApiPropertyOptional({ example: 'MAIN' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  center?: string;

  @TagNumber('Pcs')
  pcs?: string;

  @TagNumber('Labour Rate')
  labour_rate?: string;

  @TagNumber('Oth Gold Wt')
  oth_gold_wt?: string;

  @TagNumber('Di. Pcs')
  di_pcs?: string;

  @TagNumber('Di. Wt')
  di_wt?: string;

  @TagNumber('Di. Amt')
  di_amt?: string;

  @TagNumber('Cost MRP')
  cost_mrp?: string;

  @TagNumber('MRP')
  mrp?: string;
}

export class CreateProductDto {
  @ApiProperty({ example: 'RG001' })
  @IsString()
  @IsNotEmpty()
  sku: string;

  @ApiProperty({ example: '22K Traditional Gold Ring' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: '22k-traditional-gold-ring' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({ example: 'Intricately handcrafted 22 karat gold ring.' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: '22K handcrafted gold ring' })
  @IsOptional()
  @IsString()
  short_description?: string;

  @ApiPropertyOptional({ example: 'cat-uuid' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ example: 'col-uuid' })
  @IsOptional()
  @IsString()
  collection_id?: string;

  @ApiPropertyOptional({ enum: Status, default: Status.ACTIVE })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  is_featured?: boolean;

  @ApiPropertyOptional({ example: true, description: 'Listed on the website and mobile app. Only listed products are shown to customers.' })
  @IsOptional()
  @IsBoolean()
  on_website_app?: boolean;

  @ApiPropertyOptional({ enum: SoldOutDisplay, nullable: true, description: 'Sold-out rule for this product. Null follows the website-wide setting.' })
  @IsOptional()
  @IsEnum(SoldOutDisplay)
  sold_out_display?: SoldOutDisplay | null;

  @ApiPropertyOptional({ enum: PRODUCT_TYPES, default: 'JEWELLERY', description: 'COIN keeps the product out of the metal and purity filters' })
  @IsOptional()
  @IsIn(PRODUCT_TYPES)
  product_type?: string;

  @ApiPropertyOptional({ example: 'SARA' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  brand?: string;

  @ApiPropertyOptional({ type: [String], description: 'Extra search words' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  keywords?: string[];

  @ApiPropertyOptional({ example: { ring_size: '12' }, description: "Values for the category's filter attributes" })
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string>;

  @ApiPropertyOptional({ example: 5.5, description: 'Gross weight in grams' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gross_weight?: number;

  @ApiPropertyOptional({ example: 4.8, description: 'Net weight in grams' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  net_weight?: number;

  @ApiPropertyOptional({ type: () => [CreateProductComponentDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateProductComponentDto)
  components?: CreateProductComponentDto[];

  @ApiPropertyOptional({ type: () => [ProductImageDto], description: 'Photos for the website and mobile app' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images?: ProductImageDto[];

  @ApiPropertyOptional({ type: [String], description: 'Photo links for the CMS only, the main one first. Never sent to the website or app.' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  system_photos?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Array of Branch UUIDs to associate with this product' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  branch_ids?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Explicit recommended Product IDs (You May Also Like)' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  recommended_product_ids?: string[];

  @ApiPropertyOptional({ type: () => ProductTagDetailsDto, description: 'HUID, design code and other tag details. An empty text removes that detail.' })
  @IsOptional()
  @ValidateNested()
  @Type(() => ProductTagDetailsDto)
  tag_details?: ProductTagDetailsDto;
}
