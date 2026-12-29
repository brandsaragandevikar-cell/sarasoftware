process.env.TZ = 'America/New_York'; // the computer is not in India

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { goldRateTrend } from '../src/utils/chartData.ts';
import { indiaDay, indiaInputToIso, showDate, showDateTime, showDayMonth, showDayMonthTime } from '../src/utils/date.ts';

const t = '2026-12-31T19:05:00.000Z'; // 1 January 2027, 12:35 am in India

describe('dates are always in Indian time', () => {
  it('runs on a computer in another time zone', () => assert.equal(new Date(t).getHours(), 14));

  it('shows a date and time', () => {
    assert.equal(showDate(t), '01/01/2027');
    assert.equal(showDateTime(t), '01/01/2027, 12:35 am');
    assert.equal(showDayMonth(t), '1 Jan');
    assert.equal(showDayMonthTime(t), '1 Jan, 12:35 am');
    assert.equal(showDateTime(new Date(t)), showDateTime(Date.parse(t)));
  });

  it('shows a day without a time as that day', () => assert.equal(showDate('2026-12-29'), '29/12/2026'));

  it('is not moved by the hour New York skips in March', () => {
    assert.equal(showDateTime('2026-03-07T21:00:00.000Z'), '08/03/2026, 2:30 am');
  });

  it('shows - when there is no date', () => {
    for (const nothing of [null, undefined, '', 'abc'])
      for (const show of [showDate, showDateTime, showDayMonth, showDayMonthTime]) assert.equal(show(nothing), '-');
  });

  it('gives the day in India for a date box', () => {
    assert.equal(indiaDay(t), '2027-01-01');
    assert.match(indiaDay(), /^\d{4}-\d{2}-\d{2}$/);
  });

  it('reads a typed time as Indian time', () => {
    assert.equal(indiaInputToIso('2027-01-15T10:00'), '2027-01-15T04:30:00.000Z');
    assert.equal(indiaInputToIso('2026-03-08T02:30'), '2026-03-07T21:00:00.000Z');
  });

  it('puts two rate changes of one Indian day in one point of the chart', () => {
    const change = (new_rate: number, created_at: string) => ({ new_rate, created_at, rate: { material: 'GOLD', purity: '22K' } });
    // 9 am and 11 am on 20 December in India: two different days in New York
    const points = goldRateTrend([change(7000, '2026-12-20T03:30:00Z'), change(7100, '2026-12-20T05:30:00Z')] as never, Date.parse(t));
    assert.equal(points.length, 2); // that day, and now
  });
});
