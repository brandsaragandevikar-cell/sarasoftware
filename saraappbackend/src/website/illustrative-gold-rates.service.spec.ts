import { describe, it, expect, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { IllustrativeGoldRatesService } from './illustrative-gold-rates.service';

const SAMPLE = [13835, 14005, 14990, 13200, 13460, 14685, 13905, 12790, 11810, 11870];

function setup(stored: { month: number; rate_per_gram: number }[]) {
  const prisma = {
    illustrativeGoldRate: {
      findMany: vi.fn(async () => stored.map((r) => ({ ...r, updated_at: new Date('2026-12-14T10:00:00Z') }))),
      upsert: vi.fn((args: unknown) => args),
    },
    $transaction: vi.fn(async (ops: unknown[]) => ops),
  };
  const revalidator = { refresh: vi.fn(async () => undefined) };
  return { svc: new IllustrativeGoldRatesService(prisma as never, revalidator as never), prisma, revalidator };
}

describe('IllustrativeGoldRatesService', () => {
  it('returns all 10 months with per gram and per 10 gm rates', async () => {
    const { svc } = setup(SAMPLE.map((r, i) => ({ month: i + 1, rate_per_gram: r })));
    const res = await svc.list();
    expect(res.months).toHaveLength(10);
    expect(res.months[0]).toEqual({ month: 1, rate_per_gram: 13835, rate_per_10g: 138350 });
    expect(res.months[9].rate_per_10g).toBe(118700);
  });

  it('keeps a missing month as null instead of guessing', async () => {
    const { svc } = setup([{ month: 1, rate_per_gram: 13835 }]);
    const res = await svc.list();
    expect(res.months[1]).toEqual({ month: 2, rate_per_gram: null, rate_per_10g: null });
  });

  it('saves all 10 months and refreshes the website', async () => {
    const { svc, prisma, revalidator } = setup([]);
    await svc.update({ rates: SAMPLE.map((r, i) => ({ month: i + 1, rate_per_gram: r })) });
    expect(prisma.illustrativeGoldRate.upsert).toHaveBeenCalledTimes(10);
    expect(revalidator.refresh).toHaveBeenCalled();
  });

  it('rejects incomplete or invalid input', async () => {
    const { svc } = setup([]);
    await expect(svc.update({ rates: [{ month: 1, rate_per_gram: 13835 }] })).rejects.toBeInstanceOf(BadRequestException);
    const bad = SAMPLE.map((r, i) => ({ month: i + 1, rate_per_gram: i === 3 ? 0 : r }));
    await expect(svc.update({ rates: bad })).rejects.toBeInstanceOf(BadRequestException);
    const dup = SAMPLE.map((r, i) => ({ month: i === 9 ? 1 : i + 1, rate_per_gram: r }));
    await expect(svc.update({ rates: dup })).rejects.toBeInstanceOf(BadRequestException);
  });
});
