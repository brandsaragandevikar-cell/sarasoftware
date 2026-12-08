import { IsArray, IsBoolean, IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, ValidateIf, ValidateNested } from 'class-validator';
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
}
