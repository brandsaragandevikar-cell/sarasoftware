import { HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { Prisma, WebsiteInquiryStatus } from '@prisma/client';
import { createHash, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CreateWebsiteInquiryDto, ListWebsiteInquiriesQuery, UpdateWebsiteInquiryDto } from './dto/website-content.dto';

/** Same person sending the same request again within this window is treated as a duplicate. */
export const DUPLICATE_WINDOW_MINUTES = 10;
/** Backstop against flooding (the website applies stricter limits first). */
export const MAX_PER_CONTACT_PER_WINDOW = 5;

/** Keeps only flat, short, primitive values (max 20 keys) from the free-form `details` object. */
export function cleanDetails(details: unknown): Record<string, string | number | boolean | null> | undefined {
  if (!details || typeof details !== 'object' || Array.isArray(details)) return undefined;
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(details as Record<string, unknown>).slice(0, 20)) {
    if (!/^[a-zA-Z][a-zA-Z0-9_]{0,39}$/.test(key)) continue;
    if (value === null || typeof value === 'number' || typeof value === 'boolean') out[key] = value;
    else if (typeof value === 'string') out[key] = value.replace(/[<>]/g, '').slice(0, 500);
  }
  return Object.keys(out).length ? out : undefined;
}

export function inquiryFingerprint(dto: CreateWebsiteInquiryDto): string {
  const details = dto.details
    ? Object.keys(dto.details)
        .sort()
        .map((k) => `${k}=${String(dto.details![k] ?? '')}`)
    : [];
  return createHash('sha256')
    .update(
      [dto.type, dto.phone ?? '', (dto.email ?? '').toLowerCase(), dto.message ?? '', dto.product_name ?? '', dto.branch_name ?? '', ...details]
        .join('|')
        .replace(/\s+/g, ' ')
        .toLowerCase(),
    )
    .digest('hex')
    .slice(0, 40);
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

@Injectable()
export class WebsiteInquiriesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Only the website server should submit inquiries. When WEBSITE_API_KEY is set on the backend,
   * requests must carry the same value in the `x-website-key` header.
   */
  assertWebsiteKey(provided: string | undefined) {
    const expected = process.env.WEBSITE_API_KEY;
    if (!expected) return;
    if (!provided || !safeEqual(provided, expected)) throw new UnauthorizedException('Invalid website key');
  }

  async create(dto: CreateWebsiteInquiryDto, now = new Date()) {
    if (!dto.phone && !dto.email) {
      throw new HttpException('A phone number or email is required', HttpStatus.BAD_REQUEST);
    }
    dto = { ...dto, details: cleanDetails(dto.details) };
    const since = new Date(now.getTime() - DUPLICATE_WINDOW_MINUTES * 60_000);
    const fingerprint = inquiryFingerprint(dto);

    const duplicate = await this.prisma.websiteInquiry.findFirst({
      where: { fingerprint, created_at: { gte: since } },
      select: { id: true },
    });
    if (duplicate) return { id: duplicate.id, duplicate: true };

    const recent = await this.prisma.websiteInquiry.count({
      where: {
        created_at: { gte: since },
        OR: [...(dto.phone ? [{ phone: dto.phone }] : []), ...(dto.email ? [{ email: dto.email }] : [])],
      },
    });
    if (recent >= MAX_PER_CONTACT_PER_WINDOW) {
      throw new HttpException('Too many requests from this contact. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    const created = await this.prisma.websiteInquiry.create({
      data: {
        type: dto.type,
        name: dto.name ?? null,
        phone: dto.phone ?? null,
        email: dto.email ?? null,
        message: dto.message ?? null,
        branch_name: dto.branch_name ?? null,
        product_name: dto.product_name ?? null,
        product_sku: dto.product_sku ?? null,
        source_page: dto.source_page ?? null,
        details: (dto.details ?? undefined) as Prisma.InputJsonValue | undefined,
        ip_hash: dto.ip_hash ?? null,
        fingerprint,
      },
      select: { id: true },
    });
    return { id: created.id, duplicate: false };
  }

  async list(query: ListWebsiteInquiriesQuery) {
    const limit = Math.min(query.limit ?? 30, 100);
    const page = Math.max(query.page ?? 1, 1);
    const q = query.q?.trim();
    const where: Prisma.WebsiteInquiryWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.type ? { type: query.type } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q } },
              { email: { contains: q, mode: 'insensitive' } },
              { product_name: { contains: q, mode: 'insensitive' } },
              { message: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total, byStatus] = await Promise.all([
      this.prisma.websiteInquiry.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        // fingerprint / ip_hash are internal and never sent to the CMS
        select: {
          id: true,
          type: true,
          name: true,
          phone: true,
          email: true,
          message: true,
          details: true,
          branch_name: true,
          product_name: true,
          product_sku: true,
          source_page: true,
          status: true,
          staff_notes: true,
          created_at: true,
          updated_at: true,
        },
      }),
      this.prisma.websiteInquiry.count({ where }),
      this.prisma.websiteInquiry.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const counts = Object.fromEntries(Object.values(WebsiteInquiryStatus).map((s) => [s, 0])) as Record<string, number>;
    for (const row of byStatus) counts[row.status] = row._count._all;
    return { items, meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), counts } };
  }

  async update(id: string, dto: UpdateWebsiteInquiryDto) {
    try {
      return await this.prisma.websiteInquiry.update({
        where: { id },
        data: {
          ...(dto.status ? { status: dto.status } : {}),
          ...(dto.staff_notes !== undefined ? { staff_notes: dto.staff_notes } : {}),
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new NotFoundException('Inquiry not found');
      }
      throw error;
    }
  }
}
