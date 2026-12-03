import { Controller, Post, Body, Headers } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { SchemePaymentsService } from './scheme-payments.service';

@ApiTags('Scheme Payments Webhook')
@Controller('api/scheme-payments/webhook')
export class RazorpayWebhookController {
  constructor(private readonly schemePaymentsService: SchemePaymentsService) {}

  @Post()
  @ApiOperation({ summary: 'Razorpay server-side webhook for payment reconciliation and idempotency' })
  async handleWebhook(@Body() body: any, @Headers('x-razorpay-signature') signature?: string) {
    return this.schemePaymentsService.handleRazorpayWebhook(body, signature);
  }
}
