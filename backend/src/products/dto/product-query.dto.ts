import { IsEnum, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Status } from '@prisma/client';

export enum ProductSortOrder {
  FEATURED = 'featured',
  NEWEST = 'newest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
  NAME_ASC = 'name_asc',
}

export class ProductQueryDto {
  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ example: 20, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(10000)
  limit?: number = 20;

  @ApiPropertyOptional({ example: 'Ring' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ example: 'GOLD' })
  @IsOptional()
  @IsString()
  metal?: string;

  @ApiPropertyOptional({ example: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: 'cat-uuid' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ example: 'col-uuid' })
  @IsOptional()
  @IsString()
  collection_id?: string;

  @ApiPropertyOptional({ enum: ProductSortOrder, default: ProductSortOrder.NEWEST })
  @IsOptional()
  @IsEnum(ProductSortOrder)
  sort?: ProductSortOrder = ProductSortOrder.NEWEST;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;

  @ApiPropertyOptional({ description: 'Optional branch UUID to apply branch tax & rounding rules' })
  @IsOptional()
  @IsString()
  branch_id?: string;
}
