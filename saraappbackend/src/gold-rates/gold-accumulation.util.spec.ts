import { describe, it, expect } from 'vitest';
import {
  AibParseError,
  accumulationWindow,
  monthKey,
  monthlyAverage,
  parseAibMonthPage,
  to22kPer10g,
} from './gold-accumulation.util';

const keys = (now: Date) => accumulationWindow(now).months.map(monthKey);

describe('accumulationWindow (Asia/Kolkata)', () => {
  it('Rule A: on the 1st shows the previous 10 completed months', () => {
    const w = accumulationWindow(new Date('2026-12-01T06:00:00+05:30'));
    expect(w.months.map(monthKey)).toEqual([
      '2026-02', '2026-03', '2026-04', '2026-05', '2026-06',
      '2026-07', '2026-08', '2026-09', '2026-10', '2026-11',
    ]);
    expect(w.windowStart).toBe('2026-02-01');
    expect(w.windowEnd).toBe('2026-11-30');
    expect(w.inProgressMonth).toBeNull();
  });

  it('Rule B: on the 2nd or later shows current month + previous 9', () => {
    const w = accumulationWindow(new Date('2026-12-14T12:00:00+05:30'));
    expect(w.months.map(monthKey)[0]).toBe('2026-03');
    expect(w.months.map(monthKey)[9]).toBe('2026-12');
    expect(w.windowEnd).toBe('2026-12-14');
    expect(w.inProgressMonth).toBe('2026-12');
  });

  it('uses IST, not UTC, around midnight', () => {
    // 30 Nov 19:00 UTC is already 1 Dec 00:30 IST => Rule A
    expect(keys(new Date('2026-11-30T19:00:00Z')).at(-1)).toBe('2026-11');
    expect(accumulationWindow(new Date('2026-11-30T19:00:00Z')).rule).toBe('previous_10_completed');
    // 1 Dec 18:31 UTC is 2 Dec 00:01 IST => Rule B
    expect(keys(new Date('2026-12-01T18:31:00Z')).at(-1)).toBe('2026-12');
  });

  it('crosses year boundaries', () => {
    expect(keys(new Date('2027-01-01T10:00:00+05:30'))).toEqual([
      '2026-03', '2026-04', '2026-05', '2026-06', '2026-07',
      '2026-08', '2026-09', '2026-10', '2026-11', '2026-12',
    ]);
  });
});

const page = `
<h2>Gold</h2>
<table><thead><tr><th>Date</th><th>Rate (per 10 g)</th><th>Change</th></tr></thead><tbody>
<tr><td><a href="#2026-11-27">27 November 2026</a></td><td>&#8377;1,26,983</td><td>+&#8377;449</td></tr>
<tr><td><a href="#2026-11-26">26 November 2026</a></td><td>₹1,26,534</td><td>+₹320</td></tr>
<tr><td><a href="#2026-11-25">25 November 2026</a></td><td>₹0</td><td>−₹3,271</td></tr>
<tr><td><a href="#2026-11-24">24 November 2026</a></td><td>—</td><td>—</td></tr>
<tr><td><a href="#2026-10-30">30 October 2026</a></td><td>₹1,30,000</td><td>—</td></tr>
<tr><td>2 November 2026</td><td>₹1,41,469</td><td>—</td></tr>
</tbody></table>
<h2>Silver</h2>
<table><tr><th>Date</th><th>Rate (per kg)</th><th>Change</th></tr>
<tr><td><a href="#2026-11-27">27 November 2026</a></td><td>₹1,60,000</td><td>+₹10</td></tr></table>`;

describe('parseAibMonthPage', () => {
  it('reads only valid gold rows for the requested month', () => {
    const r = parseAibMonthPage(page, { year: 2026, month: 11 });
    expect(r.records.map((x) => [x.date, x.rate24kPer10g])).toEqual([
      ['2026-11-02', 141469],
      ['2026-11-26', 126534],
      ['2026-11-27', 126983],
    ]);
    // zero rate, missing rate, other-month row are rejected — never stored as 0
    expect(r.rejected).toHaveLength(3);
  });

  it('fails loudly if the page structure changes', () => {
    expect(() => parseAibMonthPage('<html>no table</html>', { year: 2026, month: 11 })).toThrow(AibParseError);
  });
});

describe('monthlyAverage', () => {
  it('averages converted daily 22K values (24K x 0.916)', () => {
    const daily = [100000, 110000].map((r, i) => ({ date: `2026-11-0${i + 2}`, rate22kPer10g: to22kPer10g(r) }));
    const avg = monthlyAverage(daily);
    expect(avg.average22kPer10g).toBe(96180);
    expect(avg.recordCount).toBe(2);
    expect(avg.firstObservedDate).toBe('2026-11-02');
    expect(avg.lastObservedDate).toBe('2026-11-03');
  });

  it('returns null (unavailable) when there are no valid records', () => {
    expect(monthlyAverage([]).average22kPer10g).toBeNull();
    expect(monthlyAverage([{ date: '2026-11-02', rate22kPer10g: 0 }]).average22kPer10g).toBeNull();
  });
});
