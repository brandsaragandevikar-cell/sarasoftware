import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsNumber, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RateChangeItemDto {
  @ApiProperty()
  @IsString()
  rate_id!: string;

  @ApiProperty({ example: 122000, description: 'New rate in the unit of this metal (Gold per 10 gm)' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  rate!: number;
}

export class RequestRateChangeDto {
  @ApiProperty({ type: [RateChangeItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => RateChangeItemDto)
  changes!: RateChangeItemDto[];

  @ApiPropertyOptional({ description: 'Start date and time; now when left out' })
  @IsOptional()
  @IsDateString()
  effective_from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}
