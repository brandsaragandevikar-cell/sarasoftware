import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class BarcodeInwardItemInputDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  piece_id!: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  received_gross_weight_gm!: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  received_net_weight_gm!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  received_stone_weight_gm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mismatch_note?: string;
}

export class CreateBarcodeInwardDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  purchase_inward_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  request_key?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post_now?: boolean;

  @ApiProperty({ type: [BarcodeInwardItemInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => BarcodeInwardItemInputDto)
  items!: BarcodeInwardItemInputDto[];
}

export class TagPieceDto {
  @ApiPropertyOptional({ description: 'Optional custom barcode; auto-generated if omitted' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  actual_gross_weight_gm!: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  actual_net_weight_gm!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_stone_weight_gm?: number;

  @ApiPropertyOptional({ default: 0, description: 'Actual diamond weight in carats' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  actual_diamond_weight_ct?: number;

  @ApiPropertyOptional({ description: 'Making charge percentage (defaults to branch BillingConfig)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge_pct?: number;

  @ApiPropertyOptional({ description: 'Fixed making charge in INR' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge_fixed?: number;

  @ApiPropertyOptional({ description: 'Stone/other fixed charge in INR' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stone_charge?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  item_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  huid?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  mismatch_reason?: string;

  @ApiPropertyOptional({ default: 0.02, description: 'Weight mismatch tolerance in grams' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  tolerance_gm?: number;
}

export class CorrectPieceWeightDto {
  @ApiProperty()
  @IsNumber()
  @Min(0)
  corrected_gross_weight_gm!: number;

  @ApiProperty()
  @IsNumber()
  @Min(0)
  corrected_net_weight_gm!: number;

  @ApiPropertyOptional({ default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  corrected_stone_weight_gm?: number;

  @ApiProperty({ example: 'Scale calibration variance verified by supervisor' })
  @IsString()
  @IsNotEmpty()
  reason!: string;
}

export class CreateBarcodeOutwardDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  to_branch_id!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  to_counter_id!: string;

  @ApiPropertyOptional({ type: [String], description: 'Piece IDs or Barcodes to dispatch' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  piece_ids?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Scanned barcodes to dispatch' })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  barcodes?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  request_key?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post_now?: boolean;
}
