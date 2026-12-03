import { IsString, IsNumber, IsOptional, IsEnum, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export enum MakingChargeType {
  FIXED = 'FIXED',
  PERCENT = 'PERCENT',
}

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

  @ApiProperty({ example: 'Royal Antique 22K Gold Necklace' })
  @IsString()
  product_name!: string;

  @ApiProperty({ example: 'GOLD' })
  @IsString()
  material!: string;

  @ApiProperty({ example: '22K' })
  @IsString()
  purity!: string;

  @ApiProperty({ example: 14.85, description: 'Net gold weight in grams' })
  @IsNumber()
  @Min(0.01)
  weight_gm!: number;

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
  discount_amount?: number;
}
