import { IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class VerifyOtpDto {
  @ApiProperty({ example: '+919898045120' })
  @IsString()
  @IsIndianMobile()
  phone!: string;

  @ApiProperty({ example: '123456', description: '6-digit OTP' })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  otp!: string;
}
