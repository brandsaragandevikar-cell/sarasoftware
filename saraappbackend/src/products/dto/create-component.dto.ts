import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ComponentType } from '@prisma/client';

export class CreateProductComponentDto {
  @ApiProperty({ enum: ComponentType, example: ComponentType.METAL })
  @IsEnum(ComponentType)
  component_type: ComponentType;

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

  @ApiPropertyOptional({ example: 10 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  percentage_charge?: number;

  @ApiPropertyOptional({ example: 850, description: 'Making charge in Rs per gram' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  per_gram_charge?: number;

  @ApiPropertyOptional({ example: {} })
  @IsOptional()
  metadata?: Record<string, unknown>;
}
