import { IsString, IsNumber, IsEnum, IsOptional, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIndianMobile } from '../../common/utils/phone.util';

export enum PaymentMode {
  CASH = 'CASH',
  UPI = 'UPI',
  CARD = 'CARD',
  BANK_TRANSFER = 'BANK_TRANSFER',
}

export enum PaymentType {
  SCHEME_EMI = 'SCHEME_EMI',
  JEWELLERY_BILL = 'JEWELLERY_BILL',
  ADVANCE_BOOKING = 'ADVANCE_BOOKING',
}

export class CollectReceiptDto {
  @ApiProperty({ example: 'Aniruddha Kadia' })
  @IsString()
  customer_name!: string;

  @ApiProperty({ example: '+919898045120' })
  @IsString()
  @IsIndianMobile()
  customer_phone!: string;

  @ApiProperty({ example: 5000, description: 'Payment amount in INR' })
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiProperty({ example: PaymentMode.UPI, enum: PaymentMode })
  @IsEnum(PaymentMode)
  payment_mode!: PaymentMode;

  @ApiProperty({ example: PaymentType.SCHEME_EMI, enum: PaymentType })
  @IsEnum(PaymentType)
  payment_type!: PaymentType;

  @ApiPropertyOptional({ example: 'SCH-VRUDDHI-1049' })
  @IsOptional()
  @IsString()
  scheme_or_invoice_ref?: string;

  @ApiPropertyOptional({ example: 'UPI-REF-9023418721' })
  @IsOptional()
  @IsString()
  transaction_ref?: string;
}
