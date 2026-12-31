import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ago, alertLine, changeText, type DashboardOverview, initials, insightsOf, share, spanLabel, stockOf, tickLabel } from '../src/utils/dashboard.ts';

const NOTHING: DashboardOverview = {
  days: 30,
  sales: { value: 0, change: null },
  orders: { value: 0, change: null },
  average: { value: 0, change: null },
  customers: { value: 0, change: null },
  kinds: [{ name: 'Gold', value: 0 }, { name: 'Diamond', value: 0 }, { name: 'Silver', value: 0 }, { name: 'Other', value: 0 }],
  grewMost: null,
  recentCustomers: [],
  topProducts: [],
  stock: { inStock: 0, low: 0, out: 0 },
  sip: null,
  alerts: [],
};

describe('changeText', () => {
  it('says how much and against what', () => {
    assert.deepEqual(changeText(12.5, 30), { percent: '12.5%', note: 'vs previous 30 days', tone: 'up' });
    assert.deepEqual(changeText(-3, 7), { percent: '3%', note: 'vs previous 7 days', tone: 'down' });
    assert.deepEqual(changeText(0, 365), { percent: '0%', note: 'vs previous 12 months', tone: 'none' });
    assert.deepEqual(changeText(1250.4, 90), { percent: '1,250.4%', note: 'vs previous 90 days', tone: 'up' });
  });
  it('has no percentage when there was nothing before', () => {
    assert.deepEqual(changeText(null, 30), { percent: '', note: 'No earlier sales', tone: 'none' });
    assert.deepEqual(changeText(null, 30, 'All new'), { percent: '', note: 'All new', tone: 'none' });
  });
});

describe('insightsOf', () => {
  it('has only facts that the sales show', () => {
    assert.deepEqual(insightsOf(NOTHING), []);
    assert.deepEqual(
      insightsOf({
        ...NOTHING,
        sales: { value: 200, change: 12.5 },
        kinds: [{ name: 'Gold', value: 90 }, { name: 'Diamond', value: 110 }, { name: 'Silver', value: 0 }, { name: 'Other', value: 0 }],
        grewMost: { name: 'Bangles', more: 125000 },
      }),
      [
        { text: 'Sales are up 12.5% on the previous 30 days.', tone: 'up' },
        { text: 'Diamond jewellery is 55% of total sales.', tone: 'none' },
        { text: 'Bangles grew most of all categories: ₹1.25 L more.', tone: 'up' },
      ],
    );
    assert.deepEqual(insightsOf({ ...NOTHING, sales: { value: 0, change: -100 } }), [{ text: 'Sales are down 100% on the previous 30 days.', tone: 'down' }]);
    assert.deepEqual(insightsOf({ ...NOTHING, days: 365, sales: { value: 10, change: 0 }, kinds: [{ name: 'Other', value: 10 }] }), [
      { text: 'Sales are the same as in the previous 12 months.', tone: 'none' },
      { text: 'Other products are 100% of total sales.', tone: 'none' },
    ]);
  });
});

it('initials: two letters at most, also without a name', () => {
  assert.deepEqual(['Neha Sharma', 'riya', 'Amit Kumar Desai', '  ', 'नेहा शर्मा'].map(initials), ['NS', 'R', 'AD', '?', 'नश']);
});

it('ago: short, and never in the future', () => {
  const now = Date.parse('2026-12-31T06:30:00.000Z');
  const before = (minutes: number) => ago(new Date(now - minutes * 60_000).toISOString(), now);
  assert.deepEqual([-5, 0, 1, 59, 60, 119, 120, 1439, 1440, 2880, 10079, 10080, 43200].map(before), [
    'Just now', 'Just now', '1 min ago', '59 min ago', '1 hr ago', '1 hr ago', '2 hrs ago', '23 hrs ago', '1 day ago', '2 days ago', '6 days ago', '1 week ago', '01/12/2026',
  ]);
});

it('alertLine: what happened, how important, and where to look', () => {
  const line = (kind: Parameters<typeof alertLine>[0]['kind'], name: string, amount?: number) => alertLine({ kind, name, amount, at: '' });
  assert.deepEqual(line('LAST_PIECE', 'Gold Bangles'), { text: 'Last piece left: Gold Bangles', tone: 'bad', to: '/stock-ledger' });
  assert.deepEqual(line('NEW_CUSTOMER', 'Riya Shah'), { text: 'New customer: Riya Shah', tone: 'info', to: '/customers' });
  assert.deepEqual(line('NEW_CUSTOMER', ''), { text: 'New customer: no name', tone: 'info', to: '/customers' });
  assert.deepEqual(line('BILL_PAYMENT', 'Riya', 85000), { text: 'Payment received: ₹85,000 from Riya', tone: 'good', to: '/invoices' });
  assert.deepEqual(line('SIP_PAYMENT', 'Riya', 2000), { text: 'Gold SIP payment: ₹2,000 from Riya', tone: 'good', to: '/schemes' });
  assert.deepEqual(line('BILL_WAITING', 'Riya', 500), { text: 'Bill waiting for the cashier: ₹500, Riya', tone: 'bad', to: '/invoices' });
  assert.deepEqual(line('ENQUIRY', 'Riya'), { text: 'New website enquiry: Riya', tone: 'info', to: '/website?tab=inquiries' });
});

it('percentages of nothing are 0%', () => {
  assert.equal(share(0, 0), '0%');
  assert.equal(share(1, 3), '33%');
  assert.equal(share(1, 1000), 'under 1%');
  assert.deepEqual(stockOf({ inStock: 0, low: 0, out: 0 }), { total: 0, percent: 0 });
  assert.deepEqual(stockOf({ inStock: 2, low: 1, out: 0 }), { total: 3, percent: 67 });
});

it('spanLabel: a day, a week or a month', () => {
  assert.equal(spanLabel({ from: '2026-12-02', to: '2026-12-02' }, '1M'), '2 Dec');
  assert.equal(spanLabel({ from: '2026-12-25', to: '2026-12-31' }, '3M'), '25 Dec to 31 Dec');
  assert.equal(spanLabel({ from: '2026-12-01', to: '2026-12-31' }, '1Y'), 'Dec 2026');
  assert.deepEqual([tickLabel({ from: '2026-12-02' }, '1M'), tickLabel({ from: '2026-12-25' }, '3M'), tickLabel({ from: '2026-01-01' }, '6M')], ['2 Dec', '25 Dec', 'Jan']);
});
