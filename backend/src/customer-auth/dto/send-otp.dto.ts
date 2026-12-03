import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class SendOtpDto {
  @ApiProperty({ example: '+919898045120', description: '10-digit Indian mobile number' })
  @IsString()
  @IsIndianMobile()
  phone!: string;
}
