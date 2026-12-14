import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  AIB_HISTORY_URL,
  AIB_SOURCE_NAME,
  AIB_SOURCE_PURITY,
  AibParseError,
  GEOGRAPHIC_SCOPE,
  IST_TIMEZONE,
  PURITY_22K_FACTOR,
  SOURCE_SCOPE,
  YearMonth,
  accumulationWindow,
  addMonths,
  daysInMonth,
  istIsoString,
  istToday,
  monthKey,
  monthLabel,
  monthlyAverage,
  parseAibMonthPage,
  to22kPer10g,
} from './gold-accumulation.util';

export type MonthStatus = 'available' | 'partial' | 'unavailable';

export type AccumulationMonth = {
  month: string;
  label: string;
  average_rate_per_10g: number | null;
  record_count: number;
  first_observed_date: string | null;
  last_observed_date: string | null;
  source_name: string;
  source_scope: string;
  status: MonthStatus;
};

export type AccumulationRatesResponse = {
  geographic_scope: string;
  currency: 'INR';
  purity: '22K';
  unit: '10g';
  timezone: string;
  source_name: string;
  source_url: string;
  source_purity: string;
  conversion_factor: number;
  window_rule: string;
  window_start: string;
  window_end: string;
  months: AccumulationMonth[];
  complete: boolean;
  last_synced_at: string | null;
  last_sync_error: string | null;
  generated_at: string;
};

const FETCH_TIMEOUT_MS = 12_000;
const MAX_ATTEMPTS = 3;
/** Recent months (current + previous) are re-fetched at most this often to pick up new trading days. */
const RECENT_REFRESH_MS = 3 * 60 * 60 * 1000;
/** Older completed months that are still empty are retried at most this often. */
const EMPTY_MONTH_RETRY_MS = 12 * 60 * 60 * 1000;
/** Prepared response cache: the provider is never scraped per page view. */
const RESPONSE_CACHE_MS = 30 * 60 * 1000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class TransientFetchError extends Error {}

@Injectable()
export class GoldRatesService {
  private readonly logger = new Logger(GoldRatesService.name);
  private readonly lastAttempt = new Map<string, number>();
  private cache: { key: string; expiresAt: number; value: AccumulationRatesResponse } | null = null;
  private syncInFlight: Promise<void> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async getAccumulationRates(count = 10, now: Date = new Date()): Promise<AccumulationRatesResponse> {
    const window = accumulationWindow(now, count);
    const cacheKey = `${count}:${window.today}`;
    if (this.cache && this.cache.key === cacheKey && this.cache.expiresAt > now.getTime()) {
      return this.cache.value;
    }

    // Single-flight: concurrent requests share one sync.
    if (!this.syncInFlight) {
      this.syncInFlight = this.syncWindow(window.months, now).finally(() => {
        this.syncInFlight = null;
      });
    }
    await this.syncInFlight;

    const value = await this.buildResponse(window, now);
    this.cache = { key: cacheKey, expiresAt: now.getTime() + RESPONSE_CACHE_MS, value };
    return value;
  }

  /* ---------------------------------- sync ---------------------------------- */

  private async syncWindow(months: YearMonth[], now: Date): Promise<void> {
    const today = istToday(now);
    const current: YearMonth = { year: today.year, month: today.month };
    const recentKeys = new Set([monthKey(current), monthKey(addMonths(current, -1))]);

    const stored = await this.storedCountsByMonth(months);
    const due = months.filter((ym) => {
      const key = monthKey(ym);
      const last = this.lastAttempt.get(key) ?? 0;
      const age = now.getTime() - last;
      if (recentKeys.has(key)) return age > RECENT_REFRESH_MS;
      return (stored.get(key) ?? 0) === 0 && age > EMPTY_MONTH_RETRY_MS;
    });
    if (due.length === 0) return;

    const run = await this.prisma.goldRateSyncRun.create({
      data: { source_name: AIB_SOURCE_NAME, months_requested: due.map(monthKey), status: 'running' },
    });

    let upserted = 0;
    const errors: string[] = [];
    for (const ym of due) {
      this.lastAttempt.set(monthKey(ym), now.getTime());
      try {
        upserted += await this.syncMonth(ym);
      } catch (err) {
        const message = `${monthKey(ym)}: ${(err as Error).message}`;
        errors.push(message);
        this.logger.warn(`AIB sync failed for ${message}`);
      }
    }

    await this.prisma.goldRateSyncRun.update({
      where: { id: run.id },
      data: {
        records_upserted: upserted,
        status: errors.length === 0 ? 'success' : errors.length === due.length ? 'failed' : 'partial',
        error: errors.length ? errors.join('; ').slice(0, 2000) : null,
        finished_at: new Date(),
      },
    });
  }

  private async syncMonth(ym: YearMonth): Promise<number> {
    const url = `${AIB_HISTORY_URL}/${monthKey(ym)}`;
    const html = await this.fetchWithRetry(url);
    if (html === null) return 0; // 404: AIB has no page for this month => month stays unavailable

    const parsed = parseAibMonthPage(html, ym);
    for (const r of parsed.rejected) this.logger.warn(`AIB ${monthKey(ym)} row rejected (${r.reason}): ${r.rawRow}`);
    this.warnOnLargeJumps(parsed.records);

    const fetchedAt = new Date();
    for (const rec of parsed.records) {
      const rateDate = new Date(`${rec.date}T00:00:00.000Z`);
      const data = {
        rate_per_10g: new Prisma.Decimal(to22kPer10g(rec.rate24kPer10g).toFixed(2)),
        source_scope: SOURCE_SCOPE,
        source_purity: AIB_SOURCE_PURITY,
        source_rate_per_10g: new Prisma.Decimal(rec.rate24kPer10g),
        gst_included: false,
        conversion_factor: new Prisma.Decimal(PURITY_22K_FACTOR),
        source_url: url,
        // AIB records one national reading per trading day at 03:00 IST.
        source_timestamp: new Date(`${rec.date}T03:00:00+05:30`),
        fetched_at: fetchedAt,
        is_valid: true,
        raw_payload: { row: rec.rawRow },
      };
      await this.prisma.goldRateDaily.upsert({
        where: {
          rate_date_geographic_scope_purity_source_name: {
            rate_date: rateDate,
            geographic_scope: GEOGRAPHIC_SCOPE,
            purity: '22K',
            source_name: AIB_SOURCE_NAME,
          },
        },
        create: { rate_date: rateDate, geographic_scope: GEOGRAPHIC_SCOPE, region: 'India', purity: '22K', source_name: AIB_SOURCE_NAME, ...data },
        update: data,
      });
    }
    return parsed.records.length;
  }

  private warnOnLargeJumps(records: { date: string; rate24kPer10g: number }[]) {
    for (let i = 1; i < records.length; i++) {
      const change = Math.abs(records[i].rate24kPer10g / records[i - 1].rate24kPer10g - 1);
      if (change > 0.08) {
        this.logger.warn(`AIB day-to-day move of ${(change * 100).toFixed(1)}% on ${records[i].date}; please review.`);
      }
    }
  }

  /** Returns the page HTML, or null for 404. Retries timeouts, 429 and 5xx with exponential backoff. */
  private async fetchWithRetry(url: string): Promise<string | null> {
    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      try {
        const res = await fetch(url, {
          headers: {
            Accept: 'text/html',
            'User-Agent': 'SARA-Gandevikar-Jewellers-RateSync/1.0 (+https://saragandevikarjewellers.com)',
          },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (res.status === 404) return null;
        if (res.status === 429 || res.status >= 500) throw new TransientFetchError(`HTTP ${res.status}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
      } catch (err) {
        lastError = err as Error;
        const transient = err instanceof TransientFetchError || (err as Error).name === 'TimeoutError' || (err as Error).name === 'TypeError';
        if (!transient || err instanceof AibParseError || attempt === MAX_ATTEMPTS) break;
        await sleep(500 * 3 ** (attempt - 1));
      }
    }
    throw lastError ?? new Error('Unknown fetch error');
  }

  /* --------------------------------- reading --------------------------------- */

  private monthRange(months: YearMonth[]) {
    const first = months[0];
    const last = months[months.length - 1];
    return {
      gte: new Date(Date.UTC(first.year, first.month - 1, 1)),
      lte: new Date(Date.UTC(last.year, last.month - 1, daysInMonth(last))),
    };
  }

  private async loadDaily(months: YearMonth[]) {
    return this.prisma.goldRateDaily.findMany({
      where: {
        source_name: AIB_SOURCE_NAME,
        geographic_scope: GEOGRAPHIC_SCOPE,
        purity: '22K',
        is_valid: true,
        rate_date: this.monthRange(months),
      },
      select: { rate_date: true, source_rate_per_10g: true },
      orderBy: { rate_date: 'asc' },
    });
  }

  private async storedCountsByMonth(months: YearMonth[]): Promise<Map<string, number>> {
    const rows = await this.loadDaily(months);
    const counts = new Map<string, number>();
    for (const r of rows) {
      const key = r.rate_date.toISOString().slice(0, 7);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  }

  private async buildResponse(window: ReturnType<typeof accumulationWindow>, now: Date): Promise<AccumulationRatesResponse> {
    const rows = await this.loadDaily(window.months);
    const byMonth = new Map<string, { date: string; rate22kPer10g: number }[]>();
    for (const r of rows) {
      const date = r.rate_date.toISOString().slice(0, 10);
      if (date > window.windowEnd) continue;
      const list = byMonth.get(date.slice(0, 7)) ?? [];
      // Full precision: recompute 22K from the stored original 24K value.
      list.push({ date, rate22kPer10g: to22kPer10g(Number(r.source_rate_per_10g)) });
      byMonth.set(date.slice(0, 7), list);
    }

    const months: AccumulationMonth[] = window.months.map((ym) => {
      const key = monthKey(ym);
      const avg = monthlyAverage(byMonth.get(key) ?? []);
      const status: MonthStatus =
        avg.average22kPer10g === null ? 'unavailable' : key === window.inProgressMonth ? 'partial' : 'available';
      return {
        month: key,
        label: monthLabel(ym),
        average_rate_per_10g: avg.average22kPer10g,
        record_count: avg.recordCount,
        first_observed_date: avg.firstObservedDate,
        last_observed_date: avg.lastObservedDate,
        source_name: AIB_SOURCE_NAME,
        source_scope: SOURCE_SCOPE,
        status,
      };
    });

    const [lastSuccess, lastRun] = await Promise.all([
      this.prisma.goldRateSyncRun.findFirst({
        where: { source_name: AIB_SOURCE_NAME, status: { in: ['success', 'partial'] } },
        orderBy: { started_at: 'desc' },
        select: { finished_at: true },
      }),
      this.prisma.goldRateSyncRun.findFirst({
        where: { source_name: AIB_SOURCE_NAME, status: { not: 'running' } },
        orderBy: { started_at: 'desc' },
        select: { error: true },
      }),
    ]);

    return {
      geographic_scope: GEOGRAPHIC_SCOPE,
      currency: 'INR',
      purity: '22K',
      unit: '10g',
      timezone: IST_TIMEZONE,
      source_name: AIB_SOURCE_NAME,
      source_url: AIB_HISTORY_URL,
      source_purity: AIB_SOURCE_PURITY,
      conversion_factor: PURITY_22K_FACTOR,
      window_rule: window.rule,
      window_start: window.windowStart,
      window_end: window.windowEnd,
      months,
      complete: months.every((m) => m.average_rate_per_10g !== null),
      last_synced_at: lastSuccess?.finished_at ? istIsoString(lastSuccess.finished_at) : null,
      // Provider error text stays in server logs/DB; only a flag-like summary is public.
      last_sync_error: lastRun?.error ? 'Latest refresh from All India Bullion did not complete for every month.' : null,
      generated_at: istIsoString(now),
    };
  }
}
