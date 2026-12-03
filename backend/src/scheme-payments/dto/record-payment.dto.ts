import { IsString, IsNotEmpty, IsNumber, Min, Max, IsEnum, IsOptional } from 'class-validator';
import { PaymentMode } from '@prisma/client';

export class RecordSchemePaymentDto {
  @IsString()
  @IsNotEmpty()
  scheme_id: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  installment_number: number;

  @IsNumber()
  @Min(1000)
  amount: number;

  @IsEnum(PaymentMode)
  payment_mode: PaymentMode;

  @IsString()
  @IsOptional()
  transaction_reference?: string;

  @IsString()
  @IsOptional()
  remarks?: string;
}

export class InitiateRazorpayOrderDto {
  @IsString()
  @IsNotEmpty()
  scheme_id: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  installment_number: number;

  @IsEnum(PaymentMode)
  @IsOptional()
  payment_mode?: PaymentMode;
}

export class VerifyRazorpayPaymentDto {
  @IsString()
  @IsNotEmpty()
  scheme_id: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  installment_number: number;

  @IsString()
  @IsNotEmpty()
  razorpay_order_id: string;

  @IsString()
  @IsNotEmpty()
  razorpay_payment_id: string;

  @IsString()
  @IsNotEmpty()
  razorpay_signature: string;

  @IsEnum(PaymentMode)
  @IsOptional()
  payment_mode?: PaymentMode;
}

export class RecordPaymentFailureDto {
  @IsString()
  @IsNotEmpty()
  scheme_id: string;

  @IsNumber()
  @Min(1)
  @Max(10)
  installment_number: number;

  @IsString()
  @IsNotEmpty()
  gateway_order_id: string;

  @IsString()
  @IsNotEmpty()
  failure_reason: string;
}
