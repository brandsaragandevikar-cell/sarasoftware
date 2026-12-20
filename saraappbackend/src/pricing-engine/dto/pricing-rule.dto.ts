import { DiscountBase, PricingRuleMethod, PricingRuleType } from '@prisma/client';
import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, MaxLength, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreatePricingRuleDto {
  @ApiProperty({ enum: PricingRuleType })
  @IsEnum(PricingRuleType)
  type!: PricingRuleType;

  @ApiProperty({ enum: PricingRuleMethod })
  @IsEnum(PricingRuleMethod)
  method!: PricingRuleMethod;

  @ApiProperty({ example: 12 })
  @IsNumber({ maxDecimalPlaces: 4 })
  @Min(0)
  value!: number;

  @ApiPropertyOptional({ enum: DiscountBase, description: 'Discounts only: on the making charge or on the full amount' })
  @IsOptional()
  @IsEnum(DiscountBase)
  discount_on?: DiscountBase;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional({ example: 'RG001', description: 'SKU, as another way to choose the product' })
  @IsOptional()
  @IsString()
  product_sku?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  category_id?: string;

  @ApiPropertyOptional({ example: 'GOLD' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  material?: string;

  @ApiPropertyOptional({ example: '22K' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  purity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ description: 'Start date and time; now when left out' })
  @IsOptional()
  @IsDateString()
  starts_at?: string;

  @ApiPropertyOptional({ description: 'End date and time; no end when left out' })
  @IsOptional()
  @IsDateString()
  ends_at?: string;

  @ApiProperty({ example: 'Diwali making offer' })
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}

export class DecisionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;
}

export class StopRuleDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason!: string;
}
