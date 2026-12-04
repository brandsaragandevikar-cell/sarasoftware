import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { WhatsAppDeliveryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { normalizePhone } from '../common/utils/phone.util';

export interface SendSaraCrmDocumentArgs {
  invoiceId: string;
  invoiceNumber: string;
  customerId?: string | null;
  customerName?: string | null;
  recipientPhone: string;
  requestedById?: string | null;
  totalAmount: number;
}

/**
 * Verifies SaraCRM's `X-Wacrm-Signature` header (`t=<unix_seconds>,v1=<hex HMAC-SHA256>`).
 * Matches `SaraCRM/src/lib/webhooks/sign.ts`.
 */
export function verifySaraCrmSignature(
  header: string | undefined,
  rawBody: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
  toleranceSeconds = 300,
): boolean {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(
    header.split(',').map((kv) => {
      const idx = kv.indexOf('=');
      return idx === -1 ? [kv.trim(), ''] : [kv.slice(0, idx).trim(), kv.slice(idx + 1)];
    }),
  );
  const t = Number(parts.t);
  const v1 = typeof parts.v1 === 'string' ? parts.v1.trim().toLowerCase() : '';
  if (!Number.isFinite(t) || !v1) return false;
  if (Math.abs(nowSeconds - t) > toleranceSeconds) return false;

  const expected = createHmac('sha256', secret).update(`${t}.${rawBody}`).digest('hex');
  if (expected.length !== v1.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(private readonly prisma: PrismaService) {}

  private getConfig() {
    const mode = (process.env.SARACRM_MODE || 'sandbox').toLowerCase();
    const baseUrl = (process.env.SARACRM_BASE_URL || 'http://localhost:3001').replace(/\/+$/, '');
    const apiKey = process.env.SARACRM_API_KEY || '';
    const webhookSecret = process.env.SARACRM_WEBHOOK_SECRET || '';
    const templateName = process.env.SARACRM_INVOICE_TEMPLATE_NAME || '';
    const publicBackendUrl = (process.env.PUBLIC_BACKEND_URL || 'http://localhost:3000').replace(
      /\/+$/,
      '',
    );
    return { mode, baseUrl, apiKey, webhookSecret, templateName, publicBackendUrl };
  }

  /**
   * Sends a finalized invoice PDF over SaraCRM WhatsApp API (`/api/v1/messages`)
   * and records Queued -> Sent / Failed status without altering invoice or stock records.
   */
  async sendInvoicePdf(args: SendSaraCrmDocumentArgs, retryOfAttemptId?: string) {
    const recipientPhone = normalizePhone(args.recipientPhone);
    const existingCount = await this.prisma.whatsAppDeliveryAttempt.count({
      where: { invoice_id: args.invoiceId },
    });

    const mediaToken = randomBytes(24).toString('hex');
    const attempt = await this.prisma.whatsAppDeliveryAttempt.create({
      data: {
        invoice_id: args.invoiceId,
        customer_id: args.customerId || null,
        recipient_phone: recipientPhone,
        provider: 'SARACRM',
        status: WhatsAppDeliveryStatus.QUEUED,
        attempt_number: existingCount + 1,
        media_token: mediaToken,
        requested_by_id: args.requestedById || null,
        failure_reason: retryOfAttemptId ? `Retry of attempt ${retryOfAttemptId}` : null,
      },
    });

    const cfg = this.getConfig();
    const mediaUrl = `${cfg.publicBackendUrl}/api/invoices/whatsapp-media/${mediaToken}`;
    const filename = `${args.invoiceNumber}.pdf`;

    if (cfg.mode !== 'live' || !cfg.apiKey) {
      // Sandbox mode mirrors SaraCRM's exact response envelope so workflow states remain testable locally
      const sandboxMessageId = `wamid.sandbox.${randomBytes(6).toString('hex')}`;
      const updated = await this.prisma.whatsAppDeliveryAttempt.update({
        where: { id: attempt.id },
        data: {
          status: WhatsAppDeliveryStatus.SENT,
          provider_message_id: sandboxMessageId,
          sent_at: new Date(),
          failure_reason: null,
          provider_response: {
            mode: 'sandbox',
            endpoint: `${cfg.baseUrl}/api/v1/messages`,
            mediaUrl,
            filename,
          },
        },
      });
      return updated;
    }

    const payload: Record<string, unknown> = cfg.templateName
      ? {
          to: recipientPhone,
          type: 'template',
          name: args.customerName || undefined,
          template: {
            name: cfg.templateName,
            language: 'en',
            params: {
              header: { type: 'document', link: mediaUrl, filename },
              body: [
                args.customerName || 'Valued Patron',
                args.invoiceNumber,
                `INR ${args.totalAmount.toLocaleString('en-IN')}`,
              ],
            },
          },
        }
      : {
          to: recipientPhone,
          type: 'document',
          text: `Thank you for shopping with SARA Gandevikar Jewellers. Please find your tax invoice ${args.invoiceNumber} (INR ${args.totalAmount.toLocaleString('en-IN')}) attached.`,
          media_url: mediaUrl,
          filename,
          name: args.customerName || undefined,
        };

    try {
      const response = await fetch(`${cfg.baseUrl}/api/v1/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify(payload),
      });

      const json = (await response.json().catch(() => ({}))) as any;
      if (!response.ok) {
        const reason =
          json?.error?.message || json?.message || `SaraCRM HTTP ${response.status}`;
        this.logger.warn(`SaraCRM WhatsApp send failed for ${args.invoiceNumber}: ${reason}`);
        return await this.prisma.whatsAppDeliveryAttempt.update({
          where: { id: attempt.id },
          data: {
            status: WhatsAppDeliveryStatus.FAILED,
            failed_at: new Date(),
            failure_reason: reason,
            provider_response: json,
          },
        });
      }

      const data = json?.data || json;
      return await this.prisma.whatsAppDeliveryAttempt.update({
        where: { id: attempt.id },
        data: {
          status: WhatsAppDeliveryStatus.SENT,
          provider_message_id: data?.whatsapp_message_id || data?.message_id || null,
          provider_conversation_id: data?.conversation_id || null,
          provider_contact_id: data?.contact_id || null,
          sent_at: new Date(),
          failure_reason: null,
          provider_response: json,
        },
      });
    } catch (err: unknown) {
      const reason = err instanceof Error ? err.message : 'Network error calling SaraCRM WhatsApp API';
      this.logger.warn(`SaraCRM WhatsApp exception for ${args.invoiceNumber}: ${reason}`);
      return await this.prisma.whatsAppDeliveryAttempt.update({
        where: { id: attempt.id },
        data: {
          status: WhatsAppDeliveryStatus.FAILED,
          failed_at: new Date(),
          failure_reason: reason,
        },
      });
    }
  }

  /**
   * Handles SaraCRM outbound webhook callbacks (`message.status_updated`).
   */
  async handleSaraCrmWebhook(
    signatureHeader: string | undefined,
    rawBody: string,
    payload: any,
  ) {
    const { webhookSecret } = this.getConfig();
    if (webhookSecret && !verifySaraCrmSignature(signatureHeader, rawBody, webhookSecret)) {
      throw new UnauthorizedException('Invalid SaraCRM webhook signature');
    }

    if (payload?.event !== 'message.status_updated') {
      return { received: true, ignored: true, event: payload?.event || null };
    }

    const data = payload?.data || {};
    const wamid = data.whatsapp_message_id;
    if (!wamid) {
      return { received: true, ignored: true, reason: 'missing whatsapp_message_id' };
    }

    const attempt = await this.prisma.whatsAppDeliveryAttempt.findUnique({
      where: { provider_message_id: wamid },
    });
    if (!attempt) {
      throw new NotFoundException(`WhatsApp delivery attempt for message '${wamid}' not found`);
    }

    const incoming = String(data.status || '').toLowerCase();
    let nextStatus: WhatsAppDeliveryStatus = attempt.status;
    if (incoming === 'sent') nextStatus = WhatsAppDeliveryStatus.SENT;
    else if (incoming === 'delivered' || incoming === 'read') {
      nextStatus = WhatsAppDeliveryStatus.DELIVERED;
    } else if (incoming === 'failed') nextStatus = WhatsAppDeliveryStatus.FAILED;

    const updated = await this.prisma.whatsAppDeliveryAttempt.update({
      where: { id: attempt.id },
      data: {
        status: nextStatus,
        ...(nextStatus === WhatsAppDeliveryStatus.SENT ? { sent_at: attempt.sent_at || new Date() } : {}),
        ...(nextStatus === WhatsAppDeliveryStatus.DELIVERED ? { delivered_at: new Date() } : {}),
        ...(nextStatus === WhatsAppDeliveryStatus.FAILED
          ? {
              failed_at: new Date(),
              failure_reason: data.error || data.failure_reason || 'Delivery failed at Meta WhatsApp',
            }
          : {}),
        provider_response: payload,
      },
    });

    return {
      received: true,
      attemptId: updated.id,
      status: updated.status,
    };
  }
}
