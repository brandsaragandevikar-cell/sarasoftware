import { IsString, IsNumber, IsOptional, IsEnum, Min, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export enum MakingChargeType {
  FIXED = 'FIXED',
  PERCENT = 'PERCENT',
}

/** With a product code the server knows these; for a custom order staff type them. */
const withoutCode = (dto: CreateQuotationDto) => !dto.product_sku?.trim();

export class CreateQuotationDto {
  @ApiProperty({ example: 'Ramesh Patel' })
  @IsString()
  customer_name!: string;

  @ApiProperty({ example: '+919898012345' })
  @IsString()
  @IsIndianMobile()
  customer_phone!: string;

  @ApiPropertyOptional({ example: 'prod-uuid' })
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional({ example: 'SVR-101', description: 'Product code: name, metal, weight and price come from the product' })
  @IsOptional()
  @IsString()
  product_sku?: string;

  @ApiPropertyOptional({ example: 'Royal Antique 22K Gold Necklace' })
  @ValidateIf(withoutCode)
  @IsString()
  product_name?: string;

  @ApiPropertyOptional({ example: 'GOLD' })
  @ValidateIf(withoutCode)
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K' })
  @ValidateIf(withoutCode)
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: 14.85, description: 'Net gold weight in grams' })
  @ValidateIf(withoutCode)
  @IsNumber()
  @Min(0.01)
  weight_gm?: number;

  @ApiPropertyOptional({ example: 'branch-uuid', description: 'Optional showroom branch ID for branch tax & rounding rules' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ example: 7100, description: 'Live metal rate per gram (auto-resolved from active MetalRate if omitted)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rate_per_gram?: number;

  @ApiPropertyOptional({ example: MakingChargeType.PERCENT, enum: MakingChargeType, default: MakingChargeType.PERCENT })
  @IsOptional()
  @IsEnum(MakingChargeType)
  making_charge_type?: MakingChargeType = MakingChargeType.PERCENT;

  @ApiPropertyOptional({ example: 12, description: '12% or fixed rupees (defaults to BillingConfig default_making_charge_pct if omitted)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge_value?: number;

  @ApiPropertyOptional({ example: 0, description: 'Diamond / stone value' })
  @IsOptional()
  @IsNumber()
  diamond_or_stone_val?: number;

  @ApiPropertyOptional({ example: 500, description: 'Discount in INR' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount_amount?: number;
}
