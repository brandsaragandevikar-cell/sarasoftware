import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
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
import { DiscrepancyType } from '@prisma/client';

export class CounterInwardDiscrepancyDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  barcode!: string;

  @ApiProperty({ enum: [DiscrepancyType.MISSING, DiscrepancyType.DAMAGED, DiscrepancyType.WEIGHT_MISMATCH] })
  @IsEnum(DiscrepancyType)
  discrepancy_type!: DiscrepancyType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  received_gross_weight_gm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  received_net_weight_gm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  note?: string;
}

export class ReceiveCounterInwardDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  barcode_outward_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  counter_id?: string;

  @ApiProperty({ type: [String], description: 'Scanned barcodes accepted into counter stock' })
  @IsArray()
  @IsString({ each: true })
  accepted_barcodes!: string[];

  @ApiPropertyOptional({ type: [CounterInwardDiscrepancyDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CounterInwardDiscrepancyDto)
  discrepancies?: CounterInwardDiscrepancyDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  request_key?: string;
}

export class ResolveDiscrepancyDto {
  @ApiProperty({ enum: ['RELEASE_TO_COUNTER', 'RETURN_TO_MAIN', 'KEEP_ON_HOLD'] })
  @IsString()
  @IsNotEmpty()
  action!: 'RELEASE_TO_COUNTER' | 'RETURN_TO_MAIN' | 'KEEP_ON_HOLD';

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  verified_gross_weight_gm?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  verified_net_weight_gm?: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  resolution_note!: string;
}

export class CreateCounterOutwardDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  counter_id!: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  barcodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  piece_ids?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customer_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customer_name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customer_phone?: string;

  @ApiPropertyOptional({
    default: true,
    description:
      'True when physical handover occurs at posting; false when Cashier will scan pieces upon physical receipt',
  })
  @IsOptional()
  @IsBoolean()
  immediate_handover?: boolean;

  @ApiPropertyOptional({ description: 'Optional Cashier user ID receiving custody' })
  @IsOptional()
  @IsString()
  assigned_cashier_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  request_key?: string;
}

export class ConfirmCashierReceiptDto {
  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  barcodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  piece_ids?: string[];
}

export class ReturnHandoverDto {
  @ApiProperty({ example: 'Customer cancelled purchase at billing counter' })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Specific barcodes for partial return (omit to return all remaining pieces)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  barcodes?: string[];

  @ApiPropertyOptional({
    type: [String],
    description: 'Specific piece IDs for partial return (omit to return all remaining pieces)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  piece_ids?: string[];
}

export class ConfirmReturnHandoverDto {
  @ApiPropertyOptional({
    type: [String],
    description: 'Specific barcodes physically received back at counter (omit to confirm all requested)',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  barcodes?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  piece_ids?: string[];
}
