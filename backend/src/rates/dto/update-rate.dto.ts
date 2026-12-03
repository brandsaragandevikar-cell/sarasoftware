import { IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class UpdateRateDto {
  @ApiProperty({ example: 7250 })
  @IsNumber()
  @Min(0)
  @IsNotEmpty()
  rate: number;

  @ApiPropertyOptional({ example: 'Market price revision as per bullion market' })
  @IsOptional()
  @IsString()
  reason?: string;
}
