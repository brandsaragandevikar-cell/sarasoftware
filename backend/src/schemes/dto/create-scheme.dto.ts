import { IsString, IsNotEmpty, IsNumber, Min, IsOptional, IsBoolean, ValidateIf } from 'class-validator';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class SelfEnrollDto {
  @IsString()
  @IsNotEmpty()
  branch_id: string;

  @IsNumber()
  @Min(1000)
  monthly_installment: number;

  @IsBoolean()
  @IsOptional()
  terms_accepted?: boolean;

  @IsString()
  @IsOptional()
  scheme_type_code?: string; // defaults to 'SUVARNA_SAMRUDDHI'
}

export class UpdateSchemeAmountDto {
  @IsNumber()
  @Min(1000)
  monthly_installment: number;
}

export class CancelSchemeRequestDto {
  @IsBoolean()
  acknowledged: boolean;

  @IsString()
  @IsOptional()
  reason?: string;
}

export class UpdateSchemeConfigDto {
  @IsNumber()
  @IsOptional()
  @Min(1000)
  min_installment?: number;

  @IsNumber()
  @IsOptional()
  @Min(1000)
  max_installment?: number;

  @IsNumber()
  @IsOptional()
  @Min(100)
  installment_step?: number;

  @IsNumber()
  @IsOptional()
  maturity_bonus_percentage?: number;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  terms_version?: string;

  @IsString()
  @IsOptional()
  terms_text?: string;

  @IsString()
  @IsOptional()
  cancellation_policy?: string;
}

export class SalesOpenSchemeDto {
  @IsString()
  @IsNotEmpty()
  branch_id: string;

  @IsNumber()
  @Min(1000)
  monthly_installment: number;

  @IsString()
  @IsOptional()
  customer_id?: string;

  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsString()
  @IsIndianMobile()
  customer_phone?: string;

  @IsString()
  @IsOptional()
  customer_name?: string;

  @IsString()
  @IsOptional()
  scheme_type_code?: string;
}
