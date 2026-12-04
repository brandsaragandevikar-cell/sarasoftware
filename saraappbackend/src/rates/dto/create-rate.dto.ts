import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateRateDto {
  @ApiProperty({ example: 'GOLD' })
  @IsString()
  @IsNotEmpty()
  material: string;

  @ApiProperty({ example: '22K' })
  @IsString()
  @IsNotEmpty()
  purity: string;

  @ApiProperty({ example: 7100 })
  @IsNumber()
  @Min(0)
  rate: number;

  @ApiProperty({ example: 'GM' })
  @IsString()
  @IsNotEmpty()
  unit: string;

  @ApiPropertyOptional({ example: 'INR', default: 'INR' })
  @IsOptional()
  @IsString()
  currency?: string = 'INR';

  @ApiPropertyOptional({ example: true, default: true })
  @IsOptional()
  @IsBoolean()
  is_active?: boolean = true;
}
