import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DepartmentType,
  DocumentSeriesType,
  RoundingMode,
  Status,
} from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CreateDepartmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  branch_id!: string;

  @ApiProperty({ example: 'PURCHASE' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'MAIN Purchase Department' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ enum: DepartmentType })
  @IsEnum(DepartmentType)
  type!: DepartmentType;
}

export class UpdateDepartmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

export class CreateSellingCounterDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  branch_id!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department_id?: string;

  @ApiProperty({ example: 'CTR-01' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Gold Ring Counter 1' })
  @IsString()
  @IsNotEmpty()
  name!: string;
}

export class UpdateSellingCounterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

export class CreateSupplierDto {
  @ApiProperty({ example: 'SUP-003' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 'Kalyan Bullion Artisans' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contact_person?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;
}

export class UpdateSupplierDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  contact_person?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  gstin?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  address?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  city?: string;

  @ApiPropertyOptional({ enum: Status })
  @IsOptional()
  @IsEnum(Status)
  status?: Status;
}

export class CreatePurityDto {
  @ApiProperty({ example: 'GOLD' })
  @IsString()
  @IsNotEmpty()
  material!: string;

  @ApiProperty({ example: '22K' })
  @IsString()
  @IsNotEmpty()
  purity!: string;

  @ApiPropertyOptional({ example: 91.6 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  fineness_pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  display_order?: number;
}

export class UpsertDocumentSeriesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch_id?: string | null;

  @ApiProperty({ enum: DocumentSeriesType })
  @IsEnum(DocumentSeriesType)
  doc_type!: DocumentSeriesType;

  @ApiProperty({ example: 'INV-WAG' })
  @IsString()
  @IsNotEmpty()
  prefix!: string;

  @ApiPropertyOptional({ example: '2026-27' })
  @IsOptional()
  @IsString()
  fiscal_year?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  next_seq?: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(3)
  padding?: number;
}

export class UpsertBillingConfigDto {
  @ApiPropertyOptional({ description: 'Null for global default, or specific branch_id' })
  @IsOptional()
  @IsString()
  branch_id?: string | null;

  @ApiPropertyOptional({ example: 3 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  default_gst_rate?: number;

  @ApiPropertyOptional({ enum: RoundingMode })
  @IsOptional()
  @IsEnum(RoundingMode)
  rounding_mode?: RoundingMode;

  @ApiPropertyOptional({ example: 12 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  default_making_charge_pct?: number;

  @ApiPropertyOptional({ example: 5, description: 'Maximum discount % a Cashier can apply (above requires Manager/Admin)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  cashier_max_discount_pct?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allow_manual_rate_override?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_customer_phone?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  require_supervisor_for_reversal?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  reversal_window_days?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  whatsapp_enabled?: boolean;
}
