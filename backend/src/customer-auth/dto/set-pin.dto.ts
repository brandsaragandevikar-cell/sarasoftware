import { IsString, Length, Matches, IsOptional, ValidateIf } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class SetPinDto {
  @ApiPropertyOptional({ example: '+919898045120', description: 'Optional; derived from authenticated customer JWT' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsString()
  @IsIndianMobile()
  phone?: string;

  @ApiProperty({ example: '1234', description: '4-digit MPIN' })
  @IsString()
  @Length(4, 4, { message: 'PIN must be exactly 4 digits' })
  @Matches(/^[0-9]{4}$/, { message: 'PIN must contain numbers only' })
  pin!: string;

  @ApiPropertyOptional({ example: 'Aniruddha Kadia' })
  @IsOptional()
  @IsString()
  full_name?: string;
}
