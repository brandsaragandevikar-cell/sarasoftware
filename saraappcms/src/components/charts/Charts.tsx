import type { ReactNode } from 'react';
import EChart from 'echarts-for-react/lib/core';
import { BarChart, LineChart, PieChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, MarkPointComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import type { EChartsCoreOption } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { compactRupees, formatRupees, type NamedValue, type RatePoint } from '../../utils/chartData';
import { type SalesPoint, type SalesRange, share, spanLabel, tickLabel } from '../../utils/dashboard';
import { showDayMonth } from '../../utils/date';

/*
 * CMS charts (Apache ECharts, through echarts-for-react). They are drawn as SVG, so the colours can be the theme
 * variables of index.css: a chart changes with light and dark mode by itself.
 * Load this file with React.lazy: ECharts is large and only a few pages need it. Only the parts in use are loaded.
 */
echarts.use([BarChart, LineChart, PieChart, AriaComponent, GridComponent, LegendComponent, MarkPointComponent, TooltipComponent, SVGRenderer]);

const SERIES_1 = 'var(--sara-chart-1)';
const SERIES_2 = 'var(--sara-chart-2)';
const GRID = 'color-mix(in srgb, var(--sara-fg) 10%, transparent)';
const DAY = 86_400_000;
/** ECharts measures each text before it draws, so it needs the real name of the font, not "inherit". */
const fontFamily = getComputedStyle(document.body).fontFamily;

const axisText = { color: 'var(--sara-ink-400)', fontSize: 12, margin: 8 };
const axisLine = { show: true, onZero: false, lineStyle: { color: GRID, width: 1 } };
const noLine = { show: false };
const gridLines = { show: true, lineStyle: { color: GRID, width: 1 } };
const crosshair = { type: 'line', lineStyle: { color: 'var(--sara-ink-500)', width: 1, type: 'solid' } };
/** The box at the mouse. ECharts writes the names into it as text, never as HTML. */
const tooltip = {
  trigger: 'axis',
  confine: true,
  transitionDuration: 0,
  backgroundColor: 'var(--sara-surface-2)',
  borderColor: GRID,
  borderWidth: 1,
  padding: 10,
  textStyle: { color: 'var(--sara-body)', fontSize: 13 },
  axisPointer: { type: 'shadow', shadowStyle: { color: 'var(--sara-fg)', opacity: 0.05 } },
};

/** `spoken`: what a screen reader says instead of the drawing. */
function Chart({ height, spoken, option }: { height: number; spoken: string; option: EChartsCoreOption }) {
  return (
    <EChart
      echarts={echarts}
      notMerge
      opts={{ renderer: 'svg' }}
      style={{ height, width: '100%' }}
      option={{
        animation: false,
        textStyle: { fontFamily },
        aria: { enabled: true, label: { description: spoken } },
        ...option,
      }}
    />
  );
}

const list = (data: NamedValue[], format: (v: number) => string) => data.map((d) => `${d.name}: ${format(d.value)}`).join(', ');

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
function RankedBars({ data, name, format, spoken = format }: { data: NamedValue[]; name: string; format: (v: number) => string; spoken?: (v: number) => string }) {
  return (
    <Chart
      height={Math.max(240, data.length * 34 + 10)}
      spoken={list(data, spoken)}
      option={{
        grid: { top: 0, right: 72, bottom: 0, left: 150, outerBoundsMode: 'none' },
        tooltip: { ...tooltip, valueFormatter: (v: unknown) => format(Number(v)) },
        xAxis: { type: 'value', show: false, max: 'dataMax' },
        yAxis: {
          type: 'category',
          inverse: true, // the first row at the top
          data: data.map((d) => d.name),
          axisLabel: { ...axisText, interval: 0, width: 142, overflow: 'break', lineHeight: 14 },
          axisTick: noLine,
          axisLine,
        },
        series: [
          {
            type: 'bar',
            name,
            data: data.map((d) => d.value),
            barMaxWidth: 20,
            itemStyle: { color: SERIES_1, borderRadius: [0, 4, 4, 0] },
            label: { show: true, position: 'right', color: 'var(--sara-ink-200)', fontSize: 12, formatter: ({ value }: { value: unknown }) => format(Number(value)) },
            emphasis: { disabled: true },
          },
        ],
      }}
    />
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
      <RankedBars data={data} name="Collected" format={compactRupees} spoken={formatRupees} />
    </ChartCard>
  );
}

export function MonthlyCollectionChart({ data }: { data: { month: string; totalAmountINR: number; receiptCount: number }[] }) {
  return (
    <ChartCard title="Scheme collection by month" note="April to March, verified payments" empty={!data.some((d) => d.totalAmountINR > 0) && 'No collections yet this year.'}>
      <Chart
        height={280}
        spoken={list(data.map((d) => ({ name: d.month, value: d.totalAmountINR })), formatRupees)}
        option={{
          grid: { top: 8, right: 8, bottom: 30, left: 72, outerBoundsMode: 'none' },
          tooltip: { ...tooltip, valueFormatter: (v: unknown, row: number) => `${formatRupees(Number(v))} (${data[row].receiptCount} receipts)` },
          xAxis: { type: 'category', data: data.map((d) => d.month), axisLabel: { ...axisText, formatter: (m: string) => m.slice(0, 3) }, axisTick: noLine, axisLine },
          yAxis: { type: 'value', splitNumber: 4, axisLabel: { ...axisText, formatter: compactRupees }, splitLine: gridLines },
          series: [
            {
              type: 'bar',
              name: 'Collected',
              data: data.map((d) => d.totalAmountINR),
              barMaxWidth: 24,
              itemStyle: { color: SERIES_1, borderRadius: [4, 4, 0, 0] },
              emphasis: { disabled: true },
            },
          ],
        }}
      />
    </ChartCard>
  );
}

export function GoldRateChart({ data }: { data: RatePoint[] }) {
  const last = data.at(-1);
  const lines = [
    { name: 'Gold 24K', key: 'k24', color: SERIES_1 },
    { name: 'Gold 22K', key: 'k22', color: SERIES_2 },
  ] as const;
  return (
    <ChartCard title="Gold rate trend" note="Per 10 gm, excluding GST, last 90 days" empty={data.length === 0 && 'No rate changes recorded yet.'}>
      <Chart
        height={300}
        spoken={`Rate now. ${lines.map((l) => `${l.name}: ${last?.[l.key] ? formatRupees(last[l.key]!) : 'not recorded'}`).join(', ')}`}
        option={{
          grid: { top: 40, right: 20, bottom: 30, left: 76, outerBoundsMode: 'none' },
          legend: { top: 0, left: 0, padding: 0, itemWidth: 14, itemHeight: 8, itemGap: 10, selectedMode: false, textStyle: { color: 'var(--sara-ink-300)', fontSize: 12 } },
          tooltip: {
            ...tooltip,
            axisPointer: { ...crosshair, label: { formatter: ({ value }: { value: unknown }) => showDayMonth(Number(value)) } },
            valueFormatter: (v: unknown) => (v === undefined || v === null ? '-' : formatRupees(Number(v))),
          },
          xAxis: {
            type: 'time',
            min: 'dataMin',
            max: 'dataMax',
            minInterval: DAY,
            splitNumber: 4, // 90 days: a date for each half month
            axisLabel: { ...axisText, formatter: (t: number) => showDayMonth(t), hideOverlap: true },
            axisTick: noLine,
            axisLine,
          },
          yAxis: { type: 'value', scale: true, splitNumber: 4, axisLabel: { ...axisText, formatter: compactRupees }, splitLine: gridLines },
          // A rate holds until the next change, so the lines go in steps
          series: lines.map((l) => ({
            type: 'line',
            name: l.name,
            step: 'end',
            data: data.map((d) => [d.time, d[l.key]]),
            showSymbol: false,
            symbol: 'circle',
            symbolSize: 10,
            itemStyle: { color: l.color },
            lineStyle: { color: l.color, width: 2 },
            emphasis: { scale: false, itemStyle: { color: l.color }, lineStyle: { color: l.color, width: 2 } },
            // A dot at the rate of today
            markPoint: {
              silent: true,
              symbol: 'circle',
              symbolSize: 10,
              label: { show: false },
              itemStyle: { color: l.color, borderColor: 'var(--sara-surface)', borderWidth: 2 },
              data: last?.[l.key] ? [{ coord: [last.time, last[l.key]] }] : [],
            },
          })),
        }}
      />
    </ChartCard>
  );
}

/** Sales of each day, week or month. Only the drawing; the card around it is in components/dashboard. */
export function SalesChart({ points, range }: { points: SalesPoint[]; range: SalesRange }) {
  const orders = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'order' : 'orders'}`;
  // Names below the chart: every 7th day, 3rd week, each month or every 2nd month, counted back from today
  const step = { '1M': 7, '3M': 3, '6M': 1, '1Y': 2 }[range];
  return (
    <Chart
      height={240}
      spoken={points.filter((p) => p.orders > 0).map((p) => `${spanLabel(p, range)}: ${formatRupees(p.value)}, ${orders(p.orders)}`).join('; ')}
      option={{
        grid: { top: 12, right: 22, bottom: 28, left: 62, outerBoundsMode: 'none' },
        tooltip: { ...tooltip, axisPointer: crosshair, valueFormatter: (v: unknown, row: number) => `${formatRupees(Number(v))} (${orders(points[row].orders)})` },
        xAxis: {
          type: 'category',
          boundaryGap: false,
          data: points.map((p) => spanLabel(p, range)),
          axisLabel: { ...axisText, formatter: (_: string, i: number) => tickLabel(points[i], range), interval: (i: number) => (points.length - 1 - i) % step === 0, hideOverlap: true, showMaxLabel: true },
          axisTick: noLine,
          axisLine,
        },
        yAxis: { type: 'value', splitNumber: 3, axisLabel: { ...axisText, formatter: compactRupees }, splitLine: gridLines },
        series: [
          {
            type: 'line',
            name: 'Sales',
            data: points.map((p) => p.value),
            showSymbol: false,
            symbol: 'circle',
            symbolSize: 10,
            itemStyle: { color: SERIES_1 },
            lineStyle: { color: SERIES_1, width: 2 },
            areaStyle: { color: SERIES_1, opacity: 0.12 },
            emphasis: { scale: false, itemStyle: { color: SERIES_1 }, lineStyle: { color: SERIES_1, width: 2 } },
          },
        ],
      }}
    />
  );
}

export interface RingPart extends NamedValue {
  color: string;
}

/** A ring of parts with one number in the middle. The names and numbers of the parts stand beside it, in the card. */
export function RingChart({ parts, size, middle, note, format }: { parts: RingPart[]; size: number; middle: string; note: string; format: (v: number) => string }) {
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  return (
    <div className="relative shrink-0" style={{ width: size }}>
      <Chart
        height={size}
        spoken={parts.map((p) => `${p.name}: ${format(p.value)}, ${share(p.value, total)}`).join('; ')}
        option={{
          tooltip: { ...tooltip, trigger: 'item', valueFormatter: (v: unknown) => `${format(Number(v))} (${share(Number(v), total)})` },
          series: [
            {
              type: 'pie',
              radius: ['68%', '100%'],
              data: parts.filter((p) => p.value > 0).map((p) => ({ name: p.name, value: p.value, itemStyle: { color: p.color } })),
              // A line in the colour of the card between the parts
              itemStyle: { borderColor: 'var(--sara-surface)', borderWidth: parts.filter((p) => p.value > 0).length > 1 ? 2 : 0 },
              label: { show: false },
              labelLine: { show: false },
              emphasis: { scale: false },
            },
          ],
        }}
      />
      <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[17px] font-bold leading-tight text-heading">{middle}</span>
        <span className="text-xs text-ink-400">{note}</span>
      </p>
    </div>
  );
}
