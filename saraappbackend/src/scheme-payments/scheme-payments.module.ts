import { Module } from '@nestjs/common';
import { SchemePaymentsService } from './scheme-payments.service';
import { SchemePaymentsController } from './scheme-payments.controller';
import { RazorpayWebhookController } from './razorpay-webhook.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SchemesModule } from '../schemes/schemes.module';

@Module({
  imports: [PrismaModule, SchemesModule],
  controllers: [SchemePaymentsController, RazorpayWebhookController],
  providers: [SchemePaymentsService],
  exports: [SchemePaymentsService],
})
export class SchemePaymentsModule {}
