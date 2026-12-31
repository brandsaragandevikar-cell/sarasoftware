import { useQuery } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Bell,
  CalendarCheck,
  ChartNoAxesCombined,
  ChartPie,
  Check,
  Coins,
  Gem,
  Info,
  Lightbulb,
  type LucideIcon,
  Package,
  PiggyBank,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Users,
} from 'lucide-react';
import { lazy, type ReactNode, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { canOpenCustomers, getRolePermissionSpec } from '../../config/rolePermissions';
import { WEBSITE_INQUIRY_ROLES } from '../../pages/website/websiteConfig';
import { previewUrl } from '../../pages/website/websiteApi';
import type { CmsUser } from '../../store/authStore';
import { apiRequest } from '../../utils/api';
import { compactRupees, formatRupees } from '../../utils/chartData';
import {
  ago,
  alertLine,
  changeText,
  type DashboardOverview,
  type Figure,
  initials,
  insightsOf,
  type Kind,
  RANGES,
  type SalesPoint,
  type SalesRange,
  share,
  stockOf,
  type Tone,
} from '../../utils/dashboard';
import { Card, linkClass, ViewAll } from './Card';

const SalesChart = lazy(() => import('../charts/Charts').then((m) => ({ default: m.SalesChart })));
const RingChart = lazy(() => import('../charts/Charts').then((m) => ({ default: m.RingChart })));

const count = (value: number) => value.toLocaleString('en-IN');
const NO_SALES = 'No sales in this period';
const TONE_TEXT: Record<Tone, string> = { up: 'text-success-400', down: 'text-danger-400', none: 'text-ink-400' };

function Empty({ children }: { children: ReactNode }) {
  return <p className="flex flex-1 items-center justify-center py-10 text-center text-sm text-ink-500">{children}</p>;
}

/** The names and numbers beside a ring */
function Legend({ rows }: { rows: { name: string; color: string; text: string }[] }) {
  return (
    <ul className="min-w-28 flex-1 space-y-2.5 text-[13px]">
      {rows.map((r) => (
        <li key={r.name} className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
          <span className="flex-1 text-ink-300">{r.name}</span>
          <span className="font-semibold text-heading">{r.text}</span>
        </li>
      ))}
    </ul>
  );
}

// ---- Row 1: the four figures ----

const LOOK = {
  gold: { card: 'border-gold-500/20 from-gold-500/8 to-gold-500/8', round: 'bg-gold-500/15 text-gold-400' },
  blue: { card: 'border-info-500/20 from-info-500/7 to-info-500/7', round: 'bg-info-500/12 text-info-400' },
  purple: { card: 'border-purple-500/20 from-purple-500/7 to-purple-500/7', round: 'bg-purple-500/12 text-purple-400' },
  green: { card: 'border-success-500/20 from-success-500/7 to-success-500/7', round: 'bg-success-500/15 text-success-400' },
};

function Total({ look, icon: Icon, label, value, figure, days, nothing }: { look: keyof typeof LOOK; icon: LucideIcon; label: string; value: string; figure: Figure; days: number; nothing?: string }) {
  const change = changeText(figure.change, days, nothing);
  return (
    <div role="group" aria-label={label} className={`flex min-w-0 items-center gap-3.5 rounded-2xl border bg-surface bg-linear-to-b p-5 ${LOOK[look].card}`}>
      <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${LOOK[look].round}`}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-medium text-ink-300">{label}</p>
        <p className="text-2xl font-bold leading-tight text-heading wrap-anywhere">{value}</p>
        <p className="mt-0.5 text-xs text-ink-400">
          {change.percent && (
            <span className={`font-semibold ${TONE_TEXT[change.tone]}`}>
              {change.tone === 'up' && <ArrowUp aria-label="up" className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" />}
              {change.tone === 'down' && <ArrowDown aria-label="down" className="mr-0.5 inline h-3.5 w-3.5 align-[-2px]" />}
              {change.percent}{' '}
            </span>
          )}
          {change.note}
        </p>
      </div>
    </div>
  );
}

export function TotalsRow({ data: d }: { data: DashboardOverview }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Total look="gold" icon={ChartNoAxesCombined} label="Total Sales" value={formatRupees(d.sales.value)} figure={d.sales} days={d.days} />
      <Total look="blue" icon={ShoppingCart} label="Total Orders" value={count(d.orders.value)} figure={d.orders} days={d.days} />
      <Total look="purple" icon={Users} label="Total Customers" value={count(d.customers.value)} figure={d.customers} days={d.days} nothing="No earlier customers" />
      <Total look="green" icon={Gem} label="Avg. Order Value" value={formatRupees(d.average.value)} figure={d.average} days={d.days} />
    </div>
  );
}

// ---- Row 2: sales over time, kinds of jewellery, last customers ----

function SalesCard({ token, user }: { token: string; user: CmsUser }) {
  const [range, setRange] = useState<SalesRange>('1M');
  const sales = useQuery({
    queryKey: ['dashboard', 'sales', user.id, user.role, range],
    queryFn: async () => (await apiRequest<{ data: { range: SalesRange; points: SalesPoint[] } }>(`/dashboard/sales?range=${range}`, token)).data,
  });
  const points = sales.data?.points ?? [];
  return (
    <Card
      icon={ChartNoAxesCombined}
      title="Sales Overview"
      className="md:col-span-2 xl:col-span-1"
      extra={
        <div role="group" aria-label="Time shown" className="flex rounded-lg bg-inset p-1 text-xs font-semibold">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={r === range}
              onClick={() => setRange(r)}
              className={`rounded-md px-2.5 py-1 transition ${r === range ? 'bg-gold-500 text-on-accent' : 'text-ink-400 hover:text-heading'}`}
            >
              {r}
            </button>
          ))}
        </div>
      }
    >
      {sales.isError ? (
        <Empty>
          <span role="alert">
            The sales did not load. <button type="button" onClick={() => void sales.refetch()} className="font-semibold underline">Try again</button>
          </span>
        </Empty>
      ) : sales.isPending ? (
        <div className="h-60 animate-pulse rounded-xl bg-fg/5" />
      ) : points.some((p) => p.orders > 0) ? (
        <Suspense fallback={<div className="h-60" />}>
          <SalesChart points={points} range={range} />
        </Suspense>
      ) : (
        <Empty>{NO_SALES}</Empty>
      )}
    </Card>
  );
}

/** The colour belongs to the kind, whatever its place */
const KIND_COLOR: Record<Kind, string> = { Gold: 'var(--sara-chart-1)', Diamond: 'var(--sara-chart-2)', Silver: 'var(--sara-chart-3)', Other: 'var(--sara-chart-4)' };

function KindsCard({ kinds }: { kinds: DashboardOverview['kinds'] }) {
  const total = kinds.reduce((sum, k) => sum + k.value, 0);
  return (
    <Card icon={ChartPie} title="Product Category Sales">
      {total > 0 ? (
        <div className="flex flex-1 flex-wrap items-center justify-center gap-5">
          <Suspense fallback={<div className="h-[150px] w-[150px]" />}>
            <RingChart size={150} middle={compactRupees(total)} note="Total sales" format={formatRupees} parts={kinds.map((k) => ({ ...k, color: KIND_COLOR[k.name] }))} />
          </Suspense>
          <Legend rows={kinds.map((k) => ({ name: k.name, color: KIND_COLOR[k.name], text: share(k.value, total) }))} />
        </div>
      ) : (
        <Empty>{NO_SALES}</Empty>
      )}
    </Card>
  );
}

function CustomersCard({ customers, to }: { customers: DashboardOverview['recentCustomers']; to: string }) {
  return (
    <Card icon={Users} title="Recent Customers" extra={<ViewAll to={to} what="customers" />}>
      {customers.length > 0 ? (
        <ul className="divide-y divide-fg/5">
          {customers.map((c, i) => (
            <li key={i} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gold-500/15 text-xs font-semibold text-gold-400">
                {initials(c.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-heading" title={c.name}>{c.name || 'No name'}</p>
                <p className="text-xs text-ink-400">Last purchase: {formatRupees(c.amount)}</p>
              </div>
              <span className="shrink-0 text-xs text-ink-400">{ago(c.at)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No sales yet</Empty>
      )}
    </Card>
  );
}

export function SalesRow({ data, token, user }: { data: DashboardOverview; token: string; user: CmsUser }) {
  return (
    <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.5fr_1.15fr_1fr]">
      <SalesCard token={token} user={user} />
      <KindsCard kinds={data.kinds} />
      <CustomersCard customers={data.recentCustomers} to={canOpenCustomers(user) ? '/customers' : '/invoices'} />
    </div>
  );
}

// ---- Row 4: stock, best products, gold booking, Gold SIP ----

function StockCard({ stock }: { stock: DashboardOverview['stock'] }) {
  const { total, percent } = stockOf(stock);
  const parts = [
    { name: 'In stock', value: stock.inStock, color: 'var(--sara-success-500)' },
    { name: 'Low stock', value: stock.low, color: 'var(--sara-warning-500)' },
    { name: 'Out of stock', value: stock.out, color: 'var(--sara-danger-500)' },
  ];
  return (
    <Card icon={Package} title="Inventory Status">
      <div className="flex flex-1 flex-wrap items-center justify-center gap-5">
        {total > 0 && (
          <Suspense fallback={<div className="h-[124px] w-[124px]" />}>
            <RingChart size={124} middle={`${percent}%`} note="In stock" format={count} parts={parts} />
          </Suspense>
        )}
        <Legend rows={parts.map((p) => ({ name: p.name, color: p.color, text: count(p.value) }))} />
      </div>
      <p className="mt-3 text-xs text-ink-500">Low: 1 piece left. Products without a barcoded piece are not counted.</p>
    </Card>
  );
}

function ProductPhoto({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="mb-2 flex h-20 w-full items-center justify-center overflow-hidden rounded-lg bg-gold-500/8 text-gold-500">
      {url && !failed ? <img src={previewUrl(url)} alt="" onError={() => setFailed(true)} className="h-full w-full object-cover" /> : <Gem className="h-8 w-8" />}
    </div>
  );
}

function ProductsCard({ data: { topProducts, days }, all }: { data: DashboardOverview; all: boolean }) {
  return (
    <Card icon={Trophy} title="Top Selling Products" extra={all && <ViewAll to="/products" what="products" />}>
      {topProducts.length > 0 ? (
        <ol className="grid flex-1 grid-cols-[repeat(auto-fit,minmax(92px,1fr))] gap-2.5">
          {topProducts.map((p, i) => {
            const change = changeText(p.change, days);
            const Arrow = change.tone === 'down' ? TrendingDown : TrendingUp;
            return (
              <li key={i} className="min-w-0 rounded-xl border border-fg/5 p-2 text-center">
                <ProductPhoto key={p.photo} url={p.photo} />
                <p className="line-clamp-2 text-[13px] text-ink-300 wrap-anywhere" title={p.name}>{p.name}</p>
                <p className="text-sm font-bold text-heading wrap-anywhere">{formatRupees(p.value)}</p>
                <p className={`text-xs font-semibold ${TONE_TEXT[change.tone]}`}>
                  {change.tone !== 'none' && <Arrow aria-label={change.tone} className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />}
                  {change.percent || change.note}
                </p>
              </li>
            );
          })}
        </ol>
      ) : (
        <Empty>{NO_SALES}</Empty>
      )}
    </Card>
  );
}

function BookingCard() {
  return (
    <Card icon={CalendarCheck} title="Gold Booking" gold>
      <div className="flex flex-1 flex-col items-center justify-center gap-3 py-4">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gold-500/15 text-gold-400">
          <Coins className="h-6 w-6" />
        </span>
        <span className="rounded-full bg-gold-500/15 px-3 py-1 text-xs font-semibold text-gold-300">Coming soon</span>
      </div>
    </Card>
  );
}

function SipCard({ sip }: { sip: NonNullable<DashboardOverview['sip']> }) {
  return (
    <Card icon={PiggyBank} title="Gold SIP Scheme" gold>
      <dl className="mb-4 flex-1">
        <dt className="text-[13px] text-ink-400">Active SIPs</dt>
        <dd className="mb-2 text-xl font-bold text-heading">{count(sip.active)}</dd>
        <dt className="text-[13px] text-ink-400">Paid in so far</dt>
        <dd className="text-xl font-bold text-heading wrap-anywhere">{formatRupees(sip.paid)}</dd>
      </dl>
      <Link to="/schemes" className="flex items-center justify-center gap-1.5 rounded-xl bg-gold-500 px-3 py-2 text-[13px] font-semibold text-on-accent transition hover:bg-gold-400">
        View Details <ArrowRight className="h-4 w-4" />
      </Link>
    </Card>
  );
}

export function StockRow({ data, user }: { data: DashboardOverview; user: CmsUser }) {
  return (
    <div className={`mb-4 grid grid-cols-1 gap-4 md:grid-cols-2 ${data.sip ? 'xl:grid-cols-[1.15fr_1.45fr_.8fr_.8fr]' : 'xl:grid-cols-[1.15fr_1.45fr_.8fr]'}`}>
      <StockCard stock={data.stock} />
      <ProductsCard data={data} all={getRolePermissionSpec(user.role).canViewCatalog} />
      <BookingCard />
      {data.sip && <SipCard sip={data.sip} />}
    </div>
  );
}

// ---- Row 5: facts and alerts; the quick actions stand before them ----

const ROUND = 'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full';
const GOOD = 'bg-success-500/15 text-success-400';
const BAD = 'bg-danger-500/12 text-danger-400';

export function InsightsCard({ data }: { data: DashboardOverview }) {
  const facts = insightsOf(data);
  return (
    <Card icon={Lightbulb} title="Business Insights">
      {facts.length > 0 ? (
        <ul className="space-y-3.5 text-[13px]">
          {facts.map((f) => (
            <li key={f.text} className="flex items-start gap-2.5">
              <span className={`${ROUND} ${f.tone === 'down' ? BAD : GOOD}`}>{f.tone === 'down' ? <TrendingDown className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}</span>
              <span className="pt-px">{f.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{NO_SALES}</Empty>
      )}
    </Card>
  );
}

const ALERT = { bad: { icon: TriangleAlert, look: BAD }, info: { icon: Info, look: 'bg-info-500/12 text-info-400' }, good: { icon: Check, look: GOOD } };
const SHOWN = 5;

export function AlertsCard({ alerts, user }: { alerts: DashboardOverview['alerts']; user: CmsUser }) {
  const [all, setAll] = useState(false);
  const perms = getRolePermissionSpec(user.role);
  const mayOpen: Record<string, boolean> = {
    '/stock-ledger': perms.canViewStockLedger,
    '/customers': canOpenCustomers(user),
    '/invoices': perms.canViewBilling,
    '/schemes': perms.canViewSchemes,
    '/website?tab=inquiries': WEBSITE_INQUIRY_ROLES.includes(user.role),
  };
  return (
    <Card
      icon={Bell}
      title="Alerts & Notifications"
      className="md:col-span-2 xl:col-span-1"
      extra={
        alerts.length > SHOWN && (
          <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={linkClass}>
            {all ? 'Show Less' : 'View All'}
          </button>
        )
      }
    >
      {alerts.length > 0 ? (
        <ul className="max-h-96 space-y-3.5 overflow-y-auto text-[13px]">
          {(all ? alerts : alerts.slice(0, SHOWN)).map((a, i) => {
            const { text, tone, to } = alertLine(a);
            const { icon: Icon, look } = ALERT[tone];
            return (
              <li key={i} className="flex items-start gap-2.5">
                <span className={`${ROUND} ${look}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="min-w-0 flex-1 pt-px wrap-anywhere">{mayOpen[to] ? <Link to={to} className="hover:underline">{text}</Link> : text}</span>
                <span className="shrink-0 pt-px text-xs text-ink-400">{ago(a.at)}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>Nothing new in the last 7 days</Empty>
      )}
    </Card>
  );
}

// ---- While loading, and when it did not load ----

export function LoadingRows() {
  return (
    <div role="status" className="animate-pulse">
      <span className="sr-only">Loading the sales figures</span>
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[1, 2, 3, 4].map((n) => <div key={n} className="h-[104px] rounded-2xl bg-fg/5" />)}
      </div>
      <div className="mb-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-[1.5fr_1.15fr_1fr]">
        <div className="h-80 rounded-2xl bg-fg/5 md:col-span-2 xl:col-span-1" />
        <div className="h-80 rounded-2xl bg-fg/5" />
        <div className="h-80 rounded-2xl bg-fg/5" />
      </div>
    </div>
  );
}

export function LoadFailed({ again }: { again: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-danger-500/20 bg-danger-500/10 p-5 text-sm text-danger-300">
      <TriangleAlert className="h-5 w-5 shrink-0" />
      <span>The sales figures did not load. Please check the internet connection.</span>
      <button type="button" onClick={again} className="font-semibold underline">Try again</button>
    </div>
  );
}
