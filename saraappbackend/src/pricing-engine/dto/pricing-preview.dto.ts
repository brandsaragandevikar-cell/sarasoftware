import { Type } from 'class-transformer';
import { LabourType } from '@prisma/client';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
  IsEnum,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PricingPreviewItemDto {
  @ApiPropertyOptional({ example: 'pc-uuid' })
  @IsOptional()
  @IsString()
  piece_id?: string;

  @ApiPropertyOptional({ example: 'prod-uuid' })
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional({ example: '22K Gold Necklace' })
  @IsOptional()
  @IsString()
  item_name?: string;

  @ApiPropertyOptional({ example: 'GOLD', default: 'GOLD' })
  @IsOptional()
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K', default: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: 10.5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  net_weight_gm?: number;

  @ApiPropertyOptional({ example: 11.2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gross_weight_gm?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  diamond_weight_ct?: number;

  @ApiPropertyOptional({ example: 7100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rate_per_gm?: number;

  @ApiPropertyOptional({ example: 8520 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge_percent?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stone_charge?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount_amount?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gst_rate?: number;
}

export class PreviewLinePricingDto {
  @ApiPropertyOptional({ description: 'Pending invoice being edited: its items keep their price for 24 hours' })
  @IsOptional()
  @IsString()
  pending_invoice_id?: string;

  @ApiPropertyOptional({ description: 'Optional branch UUID to apply branch BillingConfig' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ example: 2, description: 'Optional overall discount percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;

  @ApiProperty({ type: [PricingPreviewItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PricingPreviewItemDto)
  items!: PricingPreviewItemDto[];
}

export class PreviewProductComponentDto {
  @ApiProperty({ example: 'METAL' })
  @IsString()
  component_type!: string;

  @ApiPropertyOptional({ example: 'GOLD' })
  @IsOptional()
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: 5.25 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  weight?: number;

  @ApiPropertyOptional({ example: 'GM' })
  @IsOptional()
  @IsString()
  weight_unit?: string;

  @ApiPropertyOptional({ example: 'GOLD_22K' })
  @IsOptional()
  @IsString()
  rate_source?: string;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  fixed_charge?: number;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  percentage_charge?: number;

  @ApiPropertyOptional({ example: 850, description: 'Making charge in Rs per gram' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  per_gram_charge?: number;

  @ApiPropertyOptional({ example: 110, description: 'Labour in Rs typed on a DIAMOND, STONE or OTHER row' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  labour_amount?: number;

  @ApiPropertyOptional({ enum: LabourType, nullable: true, description: 'PERCENT = % of this row amount; FIXED = labour_amount in Rs. Null = legacy default.' })
  @IsOptional()
  @IsEnum(LabourType)
  labour_type?: LabourType | null;
}

export class PreviewProductPricingDto {
  @ApiPropertyOptional({ example: 'RG001' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiPropertyOptional({ description: 'Saved product, so that rules made for it apply' })
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional({ description: 'Category, so that its making, discount and GST rules apply' })
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ description: 'Optional branch UUID for branch GST/rounding policy' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ example: 6.16, description: 'Product Net Weight in grams; used by a metal row with no weight' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  net_weight?: number;

  @ApiProperty({ type: [PreviewProductComponentDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PreviewProductComponentDto)
  components!: PreviewProductComponentDto[];
}

export class RecalculateCatalogDto {
  @ApiPropertyOptional({ example: 'GOLD' })
  @IsOptional()
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  force_refresh?: boolean;
}
