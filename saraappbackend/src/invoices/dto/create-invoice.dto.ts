import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsEnum,
  IsArray,
  IsBoolean,
  MaxLength,
  ValidateNested,
  ArrayMinSize,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { InvoiceStatus, PaymentMode, RestockDecision } from '@prisma/client';
import { IsIndianMobile } from '../../common/utils/phone.util';

export class InvoiceItemDto {
  @ApiPropertyOptional({ description: 'Optional piece ID (for piece-level billing)' })
  @IsOptional()
  @IsString()
  piece_id?: string;

  @ApiPropertyOptional({ description: 'Optional scanned piece barcode' })
  @IsOptional()
  @IsString()
  barcode?: string;

  @ApiPropertyOptional({ description: 'Optional catalog product ID' })
  @IsOptional()
  @IsString()
  product_id?: string;

  @ApiPropertyOptional({ example: 'SKU-0001' })
  @IsOptional()
  @IsString()
  sku?: string;

  @ApiProperty({ example: 'Royal 22K Gold Necklace' })
  @IsString()
  @IsNotEmpty()
  item_name!: string;

  @ApiPropertyOptional({ example: 'Necklaces' })
  @IsOptional()
  @IsString()
  category_name?: string;

  @ApiPropertyOptional({ example: 'GOLD', default: 'GOLD' })
  @IsOptional()
  @IsString()
  material?: string;

  @ApiPropertyOptional({ example: '22K', default: '22K' })
  @IsOptional()
  @IsString()
  purity?: string;

  @ApiPropertyOptional({ example: 1, default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: 15.2 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gross_weight_gm?: number;

  @ApiPropertyOptional({ example: 14.85 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  net_weight_gm?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  diamond_weight_ct?: number;

  @ApiPropertyOptional({ example: 7100, description: 'Rate per gram in INR (auto-fetched if omitted)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  rate_per_gm?: number;

  @ApiPropertyOptional({ example: 12000, description: 'Fixed making charge in INR' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge?: number;

  @ApiPropertyOptional({ example: 12, description: 'Making charge % on metal value (used if making_charge omitted)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  making_charge_percent?: number;

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stone_charge?: number;

  @ApiPropertyOptional({ example: 500 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  discount_amount?: number;

  @ApiPropertyOptional({ example: 3, description: 'Discount percentage on this item (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;

  @ApiPropertyOptional({ example: 3, description: 'Ignored: GST always comes from the pricing rules' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  gst_rate?: number;

  @ApiPropertyOptional({ description: 'Why a manager changed the rate, a charge or a weight. Required for such a change.' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  override_reason?: string;
}

export class InvoicePaymentInputDto {
  @ApiProperty({ enum: PaymentMode, example: PaymentMode.UPI })
  @IsEnum(PaymentMode)
  payment_mode!: PaymentMode;

  @ApiProperty({ example: 50000 })
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional({ example: 'UPI-2026-998811' })
  @IsOptional()
  @IsString()
  transaction_reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class CreateInvoiceDto {
  @ApiPropertyOptional({ description: 'Showroom branch ID (required for Admin; auto-resolved for branch staff)' })
  @IsOptional()
  @IsString()
  branch_id?: string;

  @ApiPropertyOptional({ description: 'Selling Counter Outward ID from Cashier Billing Queue' })
  @IsOptional()
  @IsString()
  selling_counter_outward_id?: string;

  @ApiPropertyOptional({ description: 'Idempotency key to avoid duplicate invoices on retry/double-click' })
  @IsOptional()
  @IsString()
  request_key?: string;

  @ApiPropertyOptional({ description: 'Existing Customer ID' })
  @IsOptional()
  @IsString()
  customer_id?: string;

  @ApiPropertyOptional({ example: '+919898045120', description: 'Customer mobile number (if customer_id omitted)' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsString()
  @IsIndianMobile()
  customer_phone?: string;

  @ApiPropertyOptional({ example: 'Ramesh Patel' })
  @IsOptional()
  @IsString()
  customer_name?: string;

  @ApiPropertyOptional({ description: 'Sales Executive user ID who assisted the sale' })
  @IsOptional()
  @IsString()
  sales_executive_id?: string;

  @ApiPropertyOptional({ description: 'Optional matured Gold SIP Scheme ID redeemed against this invoice' })
  @IsOptional()
  @IsString()
  scheme_id?: string;

  @ApiPropertyOptional({ example: 54000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  scheme_redeemed_amount?: number;

  @ApiProperty({ type: [InvoiceItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items!: InvoiceItemDto[];

  @ApiPropertyOptional({ type: [InvoicePaymentInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoicePaymentInputDto)
  payments?: InvoicePaymentInputDto[];

  @ApiPropertyOptional({ enum: PaymentMode, description: 'Single payment mode shorthand if payments[] omitted' })
  @IsOptional()
  @IsEnum(PaymentMode)
  payment_mode?: PaymentMode;

  @ApiPropertyOptional({ description: 'Single payment amount shorthand if payments[] omitted (defaults to full total)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount_paid?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transaction_reference?: string;

  @ApiPropertyOptional({ example: 3, description: 'Optional overall invoice discount percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;

  @ApiPropertyOptional({ description: 'Optional flag (Sales Executives cannot finalize)' })
  @IsOptional()
  @IsBoolean()
  finalize?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class UpdatePendingInvoiceDto {
  @ApiPropertyOptional({ description: 'Existing Customer ID' })
  @IsOptional()
  @IsString()
  customer_id?: string;

  @ApiPropertyOptional({ example: '+919898045120' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsString()
  @IsIndianMobile()
  customer_phone?: string;

  @ApiPropertyOptional({ example: 'Ramesh Patel' })
  @IsOptional()
  @IsString()
  customer_name?: string;

  @ApiPropertyOptional({ type: [InvoiceItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];

  @ApiPropertyOptional({ example: 4, description: 'Overall invoice discount percentage (0-100)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;

  @ApiPropertyOptional({ description: 'Optional matured Gold SIP Scheme ID (null to remove)' })
  @IsOptional()
  @IsString()
  scheme_id?: string | null;

  @ApiPropertyOptional({ example: 54000 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  scheme_redeemed_amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class FinalizePendingInvoiceDto extends UpdatePendingInvoiceDto {
  @ApiPropertyOptional({ description: 'Idempotency key for finalization' })
  @IsOptional()
  @IsString()
  request_key?: string;

  @ApiPropertyOptional({ type: [InvoicePaymentInputDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoicePaymentInputDto)
  payments?: InvoicePaymentInputDto[];

  @ApiPropertyOptional({ enum: PaymentMode })
  @IsOptional()
  @IsEnum(PaymentMode)
  payment_mode?: PaymentMode;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  amount_paid?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transaction_reference?: string;
}

export class CancelPendingInvoiceDto {
  @ApiPropertyOptional({ example: 'Customer cancelled purchase before billing' })
  @IsOptional()
  @IsString()
  reason?: string;
}

export class RecordInvoicePaymentDto {
  @ApiProperty({ enum: PaymentMode })
  @IsEnum(PaymentMode)
  payment_mode!: PaymentMode;

  @ApiProperty({ example: 25000 })
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transaction_reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;
}

export class InvoiceQueryDto {
  @IsOptional()
  @IsString()
  branchId?: string;

  @IsOptional()
  @IsString()
  customerId?: string;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(InvoiceStatus)
  status?: InvoiceStatus;

  @IsOptional()
  @IsString()
  limit?: string;

  @IsOptional()
  @IsString()
  offset?: string;

  /** CMS table: "total:desc" (column id and direction) */
  @IsOptional()
  @IsString()
  sort?: string;

  /** CMS table: filters as JSON, one filter per column id */
  @IsOptional()
  @IsString()
  filters?: string;

  /** For /invoices/choices: the column whose values are asked for */
  @IsOptional()
  @IsString()
  column?: string;
}

export class SendInvoiceWhatsAppDto {
  @ApiPropertyOptional({ description: 'Confirmed recipient mobile number (defaults to customer phone)' })
  @ValidateIf((_, value) => value !== undefined && value !== null && String(value).trim() !== '')
  @IsString()
  @IsIndianMobile()
  phone?: string;
}

export class ReverseInvoiceDto {
  @ApiProperty({ example: 'Customer exchanged piece within approval window' })
  @IsString()
  @IsNotEmpty()
  reason!: string;

  @ApiPropertyOptional({ enum: ['RETURN', 'CANCEL'], default: 'RETURN' })
  @IsOptional()
  @IsString()
  reversal_type?: 'RETURN' | 'CANCEL';

  @ApiPropertyOptional({ description: 'Refund amount (defaults to invoice amountPaid)' })
  @IsOptional()
  @IsNumber()
  @Min(0)
  refund_amount?: number;
}

export class InspectRestockReversalDto {
  @ApiProperty({ enum: RestockDecision })
  @IsEnum(RestockDecision)
  restock_decision!: RestockDecision;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  counter_id?: string;

  @ApiProperty({ example: 'Hallmark and stone prongs intact; approved to return to counter' })
  @IsString()
  @IsNotEmpty()
  inspection_note!: string;
}
