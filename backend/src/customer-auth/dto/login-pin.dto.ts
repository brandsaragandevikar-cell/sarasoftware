import { IsString, Length, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class LoginPinDto {
  @ApiProperty({ example: '+919898045120' })
  @IsString()
  @IsIndianMobile()
  phone!: string;

  @ApiProperty({ example: '1234', description: '4-digit MPIN' })
  @IsString()
  @Length(4, 4, { message: 'PIN must be exactly 4 digits' })
  @Matches(/^[0-9]{4}$/, { message: 'PIN must contain numbers only' })
  pin!: string;
}
