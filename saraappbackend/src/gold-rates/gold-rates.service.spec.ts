import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { GoldRatesService } from './gold-rates.service';

const monthPage = (key: string, rates: number[]) => `
<table><tr><th>Date</th><th>Rate (per 10 g)</th><th>Change</th></tr>
${rates.map((r, i) => `<tr><td><a href="#${key}-${String(i + 2).padStart(2, '0')}">x</a></td><td>₹${r.toLocaleString('en-IN')}</td><td>—</td></tr>`).join('')}
</table>`;

function makePrisma() {
  const rows = new Map<string, { rate_date: Date; source_rate_per_10g: number }>();
  return {
    rows,
    goldRateDaily: {
      findMany: vi.fn(async ({ where }: any) =>
        [...rows.values()]
          .filter((r) => r.rate_date >= where.rate_date.gte && r.rate_date <= where.rate_date.lte)
          .sort((a, b) => +a.rate_date - +b.rate_date),
      ),
      upsert: vi.fn(async ({ create }: any) => {
        rows.set(create.rate_date.toISOString(), { rate_date: create.rate_date, source_rate_per_10g: Number(create.source_rate_per_10g) });
      }),
    },
    goldRateSyncRun: {
      create: vi.fn(async () => ({ id: 'run1' })),
      update: vi.fn(async () => ({})),
      findFirst: vi.fn(async () => ({ finished_at: new Date('2026-12-14T07:00:00Z'), error: null })),
    },
  };
}

describe('GoldRatesService', () => {
  const now = new Date('2026-12-14T12:00:00+05:30');
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn(async (url: string) => {
      const key = url.slice(-7);
      if (key === '2026-05') return new Response('not found', { status: 404 });
      return new Response(monthPage(key, [100000, 110000]), { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('returns 10 months with 22K monthly averages, unavailable and partial states', async () => {
    const prisma = makePrisma();
    const svc = new GoldRatesService(prisma as any);
    const res = await svc.getAccumulationRates(10, now);

    expect(res.months.map((m) => m.month)).toEqual([
      '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ]);
    const mar = res.months[0];
    expect(mar.average_rate_per_10g).toBe(96180); // mean(100000,110000) * 0.916
    expect(mar.record_count).toBe(2);
    expect(mar.status).toBe('available');
    expect(res.months[2]).toMatchObject({ month: '2026-05', average_rate_per_10g: null, status: 'unavailable' });
    expect(res.months[9].status).toBe('partial'); // current month in progress
    expect(res.complete).toBe(false);
    expect(res.geographic_scope).toBe('India-wide');
    expect(fetchMock).toHaveBeenCalledTimes(10);
    expect(fetchMock.mock.calls.every(([u]) => String(u).startsWith('https://allindiabullion.com/gold-rate-history/'))).toBe(true);
  });

  it('serves from cache and does not re-scrape filled older months', async () => {
    const prisma = makePrisma();
    const svc = new GoldRatesService(prisma as any);
    await svc.getAccumulationRates(10, now);
    await svc.getAccumulationRates(10, now);
    expect(fetchMock).toHaveBeenCalledTimes(10); // second call served from cache

    // 4 hours later (cache expired): only current + previous month are refreshed
    await svc.getAccumulationRates(10, new Date(now.getTime() + 4 * 3600_000));
    expect(fetchMock.mock.calls.slice(10).map(([u]) => String(u).slice(-7))).toEqual(['2026-11', '2026-12']);
  });
});
