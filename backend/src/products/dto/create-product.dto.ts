import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';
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

  @ApiPropertyOptional({ type: () => [ProductImageDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductImageDto)
  images?: ProductImageDto[];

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
}
