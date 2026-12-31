import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { AVAILABILITIES, METALS, PURITIES, SORTS, type SearchSort } from '../search.types';

/** "gold,silver" or a repeated parameter -> ["GOLD", "SILVER"] */
const list = (change: (v: string) => string = (v) => v, split = true) =>
  Transform(({ value }: { value: unknown }) => {
    if (value === undefined || value === '') return undefined;
    const raw = (Array.isArray(value) ? value : [value]).map((v) => (typeof v === 'string' ? v : ''));
    const parts = (split ? raw.flatMap((v) => v.split(',')) : raw).map((v) => v.trim()).filter(Boolean);
    return [...new Set(parts.map(change))];
  });
const upper = (v: string) => v.toUpperCase();

export class SearchProductsQueryDto {
  @ApiPropertyOptional({ description: 'Search words: name, category, SKU, description', example: 'gold ring' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ description: 'Category slugs or ids, comma separated. Includes sub-categories.', example: 'rings' })
  @IsOptional()
  @list()
  @IsArray()
  @ArrayMaxSize(20)
  @Matches(/^[\w&-]{1,80}$/, { each: true, message: 'category must be a category slug or id' })
  category?: string[];

  @ApiPropertyOptional({ description: 'Sub-category slugs or ids; narrows category down' })
  @IsOptional()
  @list()
  @IsArray()
  @ArrayMaxSize(20)
  @Matches(/^[\w&-]{1,80}$/, { each: true, message: 'subcategory must be a category slug or id' })
  subcategory?: string[];

  @ApiPropertyOptional({ description: 'Collection slugs or ids, comma separated' })
  @IsOptional()
  @list()
  @IsArray()
  @ArrayMaxSize(20)
  @Matches(/^[\w&-]{1,80}$/, { each: true, message: 'collection must be a collection slug or id' })
  collection?: string[];

  @ApiPropertyOptional({ enum: METALS, isArray: true, description: 'Coins are left out' })
  @IsOptional()
  @list(upper)
  @IsIn(METALS, { each: true })
  metal?: string[];

  @ApiPropertyOptional({ enum: PURITIES, isArray: true, description: '92.5 = Silver Ornaments. Coins are left out' })
  @IsOptional()
  @list(upper)
  @IsIn(PURITIES, { each: true })
  purity?: string[];

  @ApiPropertyOptional({ description: 'Brand name; repeat the parameter for several' })
  @IsOptional()
  @list(undefined, false)
  @IsArray()
  @ArrayMaxSize(20)
  @MaxLength(80, { each: true })
  brand?: string[];

  @ApiPropertyOptional({ enum: AVAILABILITIES, isArray: true })
  @IsOptional()
  @list(upper)
  @IsIn(AVAILABILITIES, { each: true })
  availability?: string[];

  @ApiPropertyOptional({ description: 'Branch codes or ids, comma separated: products in stock at one of them', example: 'DAN' })
  @IsOptional()
  @list()
  @IsArray()
  @ArrayMaxSize(20)
  @Matches(/^[\w&-]{1,80}$/, { each: true, message: 'branch must be a branch code or id' })
  branch?: string[];

  @ApiPropertyOptional({ description: 'Lowest price in INR' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  minPrice?: number;

  @ApiPropertyOptional({ description: 'Highest price in INR' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(1_000_000_000)
  maxPrice?: number;

  @ApiPropertyOptional({ description: 'Lowest net weight in grams. Products without a net weight are left out', example: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000)
  minWeight?: number;

  @ApiPropertyOptional({ description: 'Highest net weight in grams. Products without a net weight are left out', example: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  @Max(100_000)
  maxWeight?: number;

  @ApiPropertyOptional({ description: 'Category attribute as key:value; repeat the parameter for several', example: 'ring_size:12' })
  @IsOptional()
  @list(undefined, false)
  @IsArray()
  @ArrayMaxSize(30)
  @Matches(/^[a-z][a-z0-9_]{0,39}:[^\r\n]{1,80}$/, { each: true, message: 'attributes must look like ring_size:12' })
  attributes?: string[];

  @ApiPropertyOptional({ enum: SORTS, description: 'Default: relevance with search words, otherwise newest' })
  @IsOptional()
  @IsIn(SORTS)
  sort?: SearchSort;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  page: number = 1;

  @ApiPropertyOptional({ default: 24, maximum: 60 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  pageSize: number = 24;
}

export class SuggestQueryDto {
  @ApiPropertyOptional({ example: 'mangal' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(60)
  q: string;
}
