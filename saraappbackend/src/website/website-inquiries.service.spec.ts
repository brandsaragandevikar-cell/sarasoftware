import { HttpException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanDetails, inquiryFingerprint, MAX_PER_CONTACT_PER_WINDOW, WebsiteInquiriesService } from './website-inquiries.service';

describe('WebsiteInquiriesService', () => {
  let prisma: {
    websiteInquiry: Record<string, ReturnType<typeof vi.fn>>;
  };
  let service: WebsiteInquiriesService;
  const base = { type: 'contact', name: 'Ravi', phone: '9876543210', message: 'Need bangles' };

  beforeEach(() => {
    prisma = {
      websiteInquiry: {
        findFirst: vi.fn().mockResolvedValue(null),
        count: vi.fn().mockResolvedValue(0),
        create: vi.fn().mockResolvedValue({ id: 'i1' }),
        findMany: vi.fn().mockResolvedValue([]),
        groupBy: vi.fn().mockResolvedValue([{ status: 'NEW', _count: { _all: 2 } }]),
        update: vi.fn(),
      },
    };
    service = new WebsiteInquiriesService(prisma as never);
  });

  afterEach(() => {
    delete process.env.WEBSITE_API_KEY;
  });

  it('saves a new inquiry with a fingerprint', async () => {
    await expect(service.create(base)).resolves.toEqual({ id: 'i1', duplicate: false });
    const data = prisma.websiteInquiry.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ type: 'contact', phone: '9876543210', message: 'Need bangles' });
    expect(data.fingerprint).toHaveLength(40);
  });

  it('ignores the same request sent again within the window (duplicate)', async () => {
    prisma.websiteInquiry.findFirst.mockResolvedValue({ id: 'existing' });
    await expect(service.create(base)).resolves.toEqual({ id: 'existing', duplicate: true });
    expect(prisma.websiteInquiry.create).not.toHaveBeenCalled();
  });

  it('blocks flooding from one contact with 429', async () => {
    prisma.websiteInquiry.count.mockResolvedValue(MAX_PER_CONTACT_PER_WINDOW);
    const err = await service.create(base).catch((e) => e);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
  });

  it('requires a phone or an email', async () => {
    await expect(service.create({ type: 'contact', name: 'X', message: 'Hi' })).rejects.toBeInstanceOf(HttpException);
  });

  it('fingerprint is stable for the same content and differs for different content', () => {
    expect(inquiryFingerprint(base)).toBe(inquiryFingerprint({ ...base, message: 'need   BANGLES' }));
    expect(inquiryFingerprint(base)).not.toBe(inquiryFingerprint({ ...base, message: 'Need rings' }));
  });

  it('cleanDetails keeps only flat, short, safe values', () => {
    expect(
      cleanDetails({ preferredDate: '2026-12-10', nested: { a: 1 }, 'bad key': 'x', html: '<b>hi</b>', n: 3 }),
    ).toEqual({ preferredDate: '2026-12-10', html: 'bhi/b', n: 3 });
    expect(cleanDetails([1, 2])).toBeUndefined();
  });

  it('enforces the website key when configured', () => {
    expect(() => service.assertWebsiteKey(undefined)).not.toThrow(); // not configured -> open (development)
    process.env.WEBSITE_API_KEY = 'secret-key';
    expect(() => service.assertWebsiteKey(undefined)).toThrow(UnauthorizedException);
    expect(() => service.assertWebsiteKey('wrong')).toThrow(UnauthorizedException);
    expect(() => service.assertWebsiteKey('secret-key')).not.toThrow();
  });

  it('lists with filters, search and per-status counts (internal fields not selected)', async () => {
    prisma.websiteInquiry.count.mockResolvedValue(2);
    const res = await service.list({ status: 'NEW', q: 'ravi', page: 1, limit: 20 });
    const args = prisma.websiteInquiry.findMany.mock.calls[0][0];
    expect(args.where.status).toBe('NEW');
    expect(args.where.OR).toHaveLength(5);
    expect(args.select.fingerprint).toBeUndefined();
    expect(args.select.ip_hash).toBeUndefined();
    expect(res.meta.counts).toMatchObject({ NEW: 2, CONTACTED: 0, CLOSED: 0, SPAM: 0 });
  });

  it('update returns 404 for an unknown inquiry', async () => {
    prisma.websiteInquiry.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: 'test' }),
    );
    await expect(service.update('nope', { status: 'CONTACTED' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
