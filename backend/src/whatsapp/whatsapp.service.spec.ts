import { createHmac } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { UnauthorizedException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WhatsAppDeliveryStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { verifySaraCrmSignature, WhatsAppService } from './whatsapp.service';

describe('WhatsAppService (SaraCRM integration)', () => {
  let service: WhatsAppService;
  let prisma: any;
  const origEnv = { ...process.env };

  beforeEach(async () => {
    process.env.SARACRM_MODE = 'sandbox';
    process.env.SARACRM_WEBHOOK_SECRET = 'test-wacrm-secret';
    process.env.PUBLIC_BACKEND_URL = 'https://api.saragandevikaronline.com';

    const prismaMock = {
      whatsAppDeliveryAttempt: {
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn(),
        update: vi.fn(),
        findUnique: vi.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WhatsAppService,
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<WhatsAppService>(WhatsAppService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });

  it('verifies X-Wacrm-Signature HMAC header matching SaraCRM signing format', () => {
    const raw = JSON.stringify({ event: 'message.status_updated', data: { status: 'delivered' } });
    const ts = 1700000000;
    const sigHex = createHmac('sha256', 'test-wacrm-secret').update(`${ts}.${raw}`).digest('hex');
    const header = `t=${ts},v1=${sigHex}`;

    expect(verifySaraCrmSignature(header, raw, 'test-wacrm-secret', ts + 5)).toBe(true);
    expect(verifySaraCrmSignature(header, raw, 'wrong-secret', ts + 5)).toBe(false);
    expect(verifySaraCrmSignature(header, raw, 'test-wacrm-secret', ts + 900)).toBe(false);
  });

  it('sends invoice PDF via SaraCRM /api/v1/messages and marks FAILED when SaraCRM rejects', async () => {
    process.env.SARACRM_MODE = 'live';
    process.env.SARACRM_BASE_URL = 'https://crm.example.com';
    process.env.SARACRM_API_KEY = 'wacrm_live_test123';

    prisma.whatsAppDeliveryAttempt.create.mockResolvedValue({
      id: 'wa-1',
      invoice_id: 'inv-1',
      status: WhatsAppDeliveryStatus.QUEUED,
      attempt_number: 1,
      media_token: 'tok-1',
    });

    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({ error: { message: 'Meta gateway timeout' } }),
    } as Response);

    prisma.whatsAppDeliveryAttempt.update.mockResolvedValue({
      id: 'wa-1',
      status: WhatsAppDeliveryStatus.FAILED,
      failure_reason: 'Meta gateway timeout',
    });

    const failedResult = await service.sendInvoicePdf({
      invoiceId: 'inv-1',
      invoiceNumber: 'INV-WAG-2026-00001',
      recipientPhone: '9898045120',
      totalAmount: 80443,
      customerName: 'Ramesh Patel',
    });

    expect(failedResult.status).toBe(WhatsAppDeliveryStatus.FAILED);
    expect(failedResult.failure_reason).toBe('Meta gateway timeout');
  });

  it('updates WhatsAppDeliveryAttempt status to DELIVERED on signed SaraCRM webhook', async () => {
    const payload = {
      event: 'message.status_updated',
      data: {
        whatsapp_message_id: 'wamid.12345',
        conversation_id: 'conv-1',
        status: 'delivered',
      },
    };
    const rawBody = JSON.stringify(payload);
    const ts = Math.floor(Date.now() / 1000);
    const sig = `t=${ts},v1=${createHmac('sha256', 'test-wacrm-secret').update(`${ts}.${rawBody}`).digest('hex')}`;

    prisma.whatsAppDeliveryAttempt.findUnique.mockResolvedValue({
      id: 'wa-1',
      provider_message_id: 'wamid.12345',
      status: WhatsAppDeliveryStatus.SENT,
    });
    prisma.whatsAppDeliveryAttempt.update.mockResolvedValue({
      id: 'wa-1',
      status: WhatsAppDeliveryStatus.DELIVERED,
    });

    const res = await service.handleSaraCrmWebhook(sig, rawBody, payload);
    expect(res.status).toBe(WhatsAppDeliveryStatus.DELIVERED);

    await expect(
      service.handleSaraCrmWebhook('t=1,v1=deadbeef', rawBody, payload),
    ).rejects.toThrow(UnauthorizedException);
  });
});
