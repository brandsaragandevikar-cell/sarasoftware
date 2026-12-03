import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class PurchaseInwardLineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiProperty({ example: '22K Bridal Choker Necklace' })
  @IsString()
  @IsNotEmpty()
  item_name!: string;

  @ApiPropertyOptional({ example: 'DES-CHK-101' })
  @IsOptional()
  @IsString()
  design_code?: string;

  @ApiPropertyOptional({ example: 'GOLD', default: 'GOLD' })
  @IsOptional()
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K', default: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  pieces_count!: number;

  @ApiProperty({ example: 120.5 })
  @IsNumber()
  @Min(0)
  gross_weight_gm!: number;

  @ApiProperty({ example: 112.0 })
  @IsNumber()
  @Min(0)
  net_gold_weight_gm!: number;

  @ApiPropertyOptional({ example: 8.5, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stone_weight_gm?: number;

  @ApiPropertyOptional({ example: 0, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  diamond_weight_ct?: number;

  @ApiPropertyOptional({ example: 'HUID916XYZ' })
  @IsOptional()
  @IsString()
  huid?: string;

  @ApiPropertyOptional({ example: 795000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  purchase_value?: number;
}

export class CreatePurchaseInwardDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  supplier_id!: string;

  @ApiProperty({ example: 'SUP-BILL-2026-881' })
  @IsString()
  @IsNotEmpty()
  supplier_bill_number!: string;

  @ApiProperty({ example: '2026-11-29' })
  @IsDateString()
  supplier_bill_date!: string;

  @ApiPropertyOptional({ description: 'Optional MAIN branch override; defaults to MAIN Gold hub' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({ description: 'Idempotency key to prevent duplicate vouchers on double-click/retry' })
  @IsOptional()
  @IsString()
  request_key?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  post_now?: boolean;

  @ApiProperty({ type: [PurchaseInwardLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => PurchaseInwardLineDto)
  lines!: PurchaseInwardLineDto[];
}

export class ReverseVoucherDto {
  @ApiProperty({ example: 'Supplier bill weight correction required' })
  @IsString()
  @IsNotEmpty()
  correction_reason!: string;
}
