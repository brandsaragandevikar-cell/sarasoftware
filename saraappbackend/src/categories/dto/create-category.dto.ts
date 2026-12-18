import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, ValidateIf, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';

export class CategoryRecommendationRuleDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;

  @ApiPropertyOptional({ default: 8 })
  @IsOptional()
  @IsInt()
  max_products?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  targets?: string[];
}

/** A filter shown on this category's page, e.g. ring size. Products hold the value in Product.attributes. */
export class CategoryAttributeDto {
  @ApiProperty({ example: 'ring_size' })
  @Matches(/^[a-z][a-z0-9_]{0,39}$/, { message: 'Attribute key: small letters, numbers and _ only, starting with a letter' })
  key: string;

  @ApiProperty({ example: 'Ring size' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  label: string;

  @ApiPropertyOptional({ example: 'mm' })
  @IsOptional()
  @IsString()
  @MaxLength(12)
  unit?: string;
}

export class CreateCategoryDto {
  @ApiProperty({ example: 'Rings' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiPropertyOptional({ example: 'rings' })
  @IsOptional()
  @IsString()
  slug?: string;

  @ApiPropertyOptional({ example: 'Exquisite gold and diamond rings' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 'https://example.com/image.png' })
  @IsOptional()
  @IsString()
  image_url?: string;

  @ApiPropertyOptional({ enum: Status, default: Status.ACTIVE })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @ApiPropertyOptional({ example: 1, default: 0 })
  @IsOptional()
  @IsInt()
  sort_order?: number;

  @ApiPropertyOptional({
    description: 'Parent category id to make this a sub-category (website mega menu). null = top-level.',
    nullable: true,
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  parent_id?: string | null;

  @ApiPropertyOptional({ type: () => CategoryRecommendationRuleDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => CategoryRecommendationRuleDto)
  recommendation_rule?: CategoryRecommendationRuleDto;

  @ApiPropertyOptional({ type: () => [CategoryAttributeDto], description: 'Filters for this category, e.g. ring size' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => CategoryAttributeDto)
  attribute_schema?: CategoryAttributeDto[];
}
