import type { ReactNode } from 'react';
import { Bar, BarChart, CartesianGrid, LabelList, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compactRupees, formatRupees, type NamedValue, type RatePoint } from '../../utils/chartData';

/*
 * CMS charts (Recharts). Colours are theme variables from index.css, so they follow light and dark mode.
 * Load this file with React.lazy: Recharts is large and only a few pages need it.
 */
const SERIES_1 = 'var(--sara-chart-1)';
const SERIES_2 = 'var(--sara-chart-2)';
const GRID = 'color-mix(in srgb, var(--sara-fg) 10%, transparent)';
const tick = { fill: 'var(--sara-ink-400)', fontSize: 12 };
const label = { fill: 'var(--sara-ink-200)', fontSize: 12 };
const cursor = { fill: 'var(--sara-fg)', fillOpacity: 0.05 };
const tooltip = {
  contentStyle: { background: 'var(--sara-surface-2)', border: `1px solid ${GRID}`, borderRadius: 8, fontSize: 13 },
  labelStyle: { color: 'var(--sara-heading)', fontWeight: 600 },
  itemStyle: { color: 'var(--sara-body)' },
  isAnimationActive: false,
};

function ChartCard({ title, note, empty, children }: { title: string; note: string; empty?: string | false; children: ReactNode }) {
  return (
    <section className="min-w-0 bg-surface border border-fg/5 rounded-2xl p-5 shadow-lg" aria-label={title}>
      <h3 className="text-base font-semibold text-heading">{title}</h3>
      <p className="text-xs text-ink-400 mt-1 mb-4">{note}</p>
      {empty ? <p className="flex h-60 items-center justify-center text-sm text-ink-500">{empty}</p> : children}
    </section>
  );
}

/** Horizontal bars with the value at each tip. The chart grows with the number of rows. */
function RankedBars({ data, name, format }: { data: NamedValue[]; name: string; format: (v: number) => string }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(240, data.length * 34 + 10)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 72, bottom: 0, left: 0 }}>
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis type="category" dataKey="name" width={150} tick={tick} tickLine={false} axisLine={{ stroke: GRID }} interval={0} />
        <Tooltip {...tooltip} cursor={cursor} formatter={(v) => [format(Number(v)), name]} />
        <Bar dataKey="value" name={name} fill={SERIES_1} maxBarSize={20} radius={[0, 4, 4, 0]} isAnimationActive={false}>
          <LabelList dataKey="value" position="right" style={label} formatter={(v) => format(Number(v))} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ProductsByCategoryChart({ data }: { data: NamedValue[] }) {
  return (
    <ChartCard title="Products by category" note="Active products in each category" empty={data.length === 0 && 'No active products yet.'}>
      <RankedBars data={data} name="Products" format={(v) => v.toLocaleString('en-IN')} />
    </ChartCard>
  );
}

export function BranchCollectionChart({ data }: { data: NamedValue[] }) {
  return (
    <ChartCard title="Scheme collection by branch" note="Amount collected in this financial year" empty={!data.some((d) => d.value > 0) && 'No collections yet this year.'}>
      <RankedBars data={data} name="Collected" format={compactRupees} />
    </ChartCard>
  );
}

export function MonthlyCollectionChart({ data }: { data: { month: string; totalAmountINR: number; receiptCount: number }[] }) {
  return (
    <ChartCard title="Scheme collection by month" note="April to March, verified payments" empty={!data.some((d) => d.totalAmountINR > 0) && 'No collections yet this year.'}>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis dataKey="month" tickFormatter={(m: string) => m.slice(0, 3)} tick={tick} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis width={72} niceTicks="snap125" tickFormatter={compactRupees} tick={tick} tickLine={false} axisLine={false} />
          <Tooltip
            {...tooltip}
            cursor={cursor}
            formatter={(v, _name, item) => [`${formatRupees(Number(v))} (${item.payload.receiptCount} receipts)`, 'Collected']}
          />
          <Bar dataKey="totalAmountINR" name="Collected" fill={SERIES_1} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

const shortDate = (time: number) => new Date(time).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const endDot = (color: string, last: number) =>
  function EndDot({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) {
    return index === last ? <circle key={index} cx={cx} cy={cy} r={5} fill={color} stroke="var(--sara-surface)" strokeWidth={2} /> : <g key={index} />;
  };

export function GoldRateChart({ data }: { data: RatePoint[] }) {
  const last = data.length - 1;
  const line = { type: 'stepAfter' as const, strokeWidth: 2, isAnimationActive: false, activeDot: { r: 5 } };
  return (
    <ChartCard title="Gold rate trend" note="Per 10 gm, excluding GST, last 90 days" empty={data.length === 0 && 'No rate changes recorded yet.'}>
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={GRID} />
          <XAxis type="number" scale="time" dataKey="time" domain={['dataMin', 'dataMax']} tickFormatter={shortDate} minTickGap={40} tick={tick} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis width={76} domain={['auto', 'auto']} niceTicks="snap125" tickFormatter={compactRupees} tick={tick} tickLine={false} axisLine={false} />
          <Tooltip {...tooltip} labelFormatter={(t) => shortDate(Number(t))} formatter={(v) => formatRupees(Number(v))} cursor={{ stroke: 'var(--sara-ink-500)' }} />
          <Legend itemSorter={null} verticalAlign="top" align="left" height={32} formatter={(name) => <span className="text-ink-300 text-xs">{name}</span>} />
          <Line {...line} dataKey="k24" name="Gold 24K" stroke={SERIES_1} dot={endDot(SERIES_1, last)} />
          <Line {...line} dataKey="k22" name="Gold 22K" stroke={SERIES_2} dot={endDot(SERIES_2, last)} />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}
