import { lazy, Suspense, useState, useEffect } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Package,
  MapPin,
  Grid,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Lock,
  LogOut,
  TrendingUp,
  Receipt,
  PackagePlus,
  Barcode,
  Calendar,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { BUSINESS_ROLES, getRolePermissionSpec } from '../config/rolePermissions';
import { formatIndianPhone } from '../utils/phone';
import { API_BASE, apiRequest } from '../utils/api';
import { centerCards } from '../utils/centerCounts';
import { SummaryCards } from '../components/DataTable/SummaryCards';
import { AlertsCard, InsightsCard, LoadFailed, LoadingRows, SalesRow, StockRow, TotalsRow } from '../components/dashboard/BusinessCards';
import { QuickActions } from '../components/dashboard/QuickActions';
import { goldRateTrend, productsByCategory, type NamedValue, type RatePoint } from '../utils/chartData';
import { type DashboardOverview, PERIODS } from '../utils/dashboard';

const ProductsByCategoryChart = lazy(() => import('../components/charts/Charts').then((m) => ({ default: m.ProductsByCategoryChart })));
const GoldRateChart = lazy(() => import('../components/charts/Charts').then((m) => ({ default: m.GoldRateChart })));

interface StatCard {
  title: string;
  value: number | string;
  icon: React.ReactNode;
  bg: string;
  border: string;
  link?: string;
}

export default function Dashboard() {
  const { token, user, clearAuth } = useAuthStore();
  const { branches } = useSyncedBranches();
  const perms = getRolePermissionSpec(user?.role);

  // The sales figures: the server adds them up, for the branches this person may see
  const [days, setDays] = useState(30);
  const seesBusiness = BUSINESS_ROLES.includes(user?.role ?? '');
  const overview = useQuery({
    // With the person in it: nobody gets the figures that were loaded for somebody else on this computer
    queryKey: ['dashboard', 'overview', user?.id, user?.role, days],
    queryFn: async () => (await apiRequest<{ data: DashboardOverview }>(`/dashboard/overview?days=${days}`, token!)).data,
    enabled: Boolean(token) && seesBusiness,
    placeholderData: keepPreviousData, // the old figures stay, a little lighter, until the new period is there
  });
  const figures = overview.isError ? undefined : overview.data;
  const lighter = overview.isPlaceholderData ? 'opacity-60 transition-opacity' : 'transition-opacity';

  const [stats, setStats] = useState({
    products: 0,
    categories: 0,
    rates: 0,
  });
  const [loading, setLoading] = useState(true);
  const [productCards, setProductCards] = useState<Array<{ label: string; value: number; color?: string }>>([]);
  const [categoryData, setCategoryData] = useState<NamedValue[]>([]);
  const [rateTrend, setRateTrend] = useState<RatePoint[]>([]);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [productsRes, categoriesRes, ratesRes, historyRes] = await Promise.all([
          perms.canViewCatalog
            ? fetch(`${API_BASE}/admin/products?limit=10000`, { headers }).catch(() => null)
            : fetch(`${API_BASE}/products?limit=10000`).catch(() => null),
          fetch(`${API_BASE}/categories`).catch(() => null),
          fetch(`${API_BASE}/rates`).catch(() => null),
          // Rate history is open to the roles that can edit rates
          perms.canEditRates ? fetch(`${API_BASE}/admin/rates/history`, { headers }).catch(() => null) : null,
        ]);

        const [products, categories, rates, history] = await Promise.all([
          productsRes ? productsRes.json().catch(() => []) : [],
          categoriesRes ? categoriesRes.json().catch(() => []) : [],
          ratesRes ? ratesRes.json().catch(() => []) : [],
          historyRes?.ok ? historyRes.json().catch(() => []) : [],
        ]);

        let productArray: Array<{ status?: string; category?: { name?: string } | null; metadata?: unknown }> = [];
        if (Array.isArray(products)) productArray = products;
        else if (Array.isArray(products?.data)) productArray = products.data;
        else if (products?.data && Array.isArray(products.data.data)) productArray = products.data.data;

        const activeCount = productArray.filter((p) => (p.status ?? 'ACTIVE') === 'ACTIVE').length;
        const categoriesList = Array.isArray(categories) ? categories : categories?.data || [];
        const ratesList = Array.isArray(rates) ? rates : rates?.data || [];

        const historyList = Array.isArray(history) ? history : history?.data || [];

        if (active) {
          setCategoryData(productsByCategory(productArray));
          // Only the roles that manage products get the Center Name from the server
          setProductCards(
            perms.canViewCatalog && productsRes?.ok
              ? [{ label: 'Total Products', value: productArray.length, color: 'text-info-400' }, ...centerCards(productArray)]
              : [],
          );
          setRateTrend(goldRateTrend(historyList, Date.now()));
          setStats({
            products: activeCount,
            categories: Array.isArray(categoriesList) ? categoriesList.length : 0,
            rates: Array.isArray(ratesList) ? ratesList.length : 0,
          });
        }
      } catch (e) {
        console.error('Error fetching stats:', e);
      } finally {
        if (active) setLoading(false);
      }
    };

    if (token) {
      void fetchStats();
    }
    return () => {
      active = false;
    };
  }, [token, perms.canViewCatalog, perms.canEditRates]);

  const statCards: StatCard[] = [
    {
      title: 'Active Products',
      value: stats.products,
      icon: <Package className="w-6 h-6 text-info-400" />,
      bg: 'bg-info-500/10',
      border: 'border-info-500/20',
      link: perms.canViewCatalog ? '/products' : undefined,
    },
    {
      title: perms.canViewRates ? 'Live Bullion Rates' : 'Categories',
      value: perms.canViewRates ? stats.rates : stats.categories,
      icon: perms.canViewRates ? (
        <TrendingUp className="w-6 h-6 text-warning-400" />
      ) : (
        <Grid className="w-6 h-6 text-pink-400" />
      ),
      bg: perms.canViewRates ? 'bg-warning-500/10' : 'bg-pink-500/10',
      border: perms.canViewRates ? 'border-warning-500/20' : 'border-pink-500/20',
      link: perms.canViewRates ? '/rates' : perms.canViewCatalog ? '/categories' : undefined,
    },
    {
      title: 'Store Branches',
      value: branches.length,
      icon: <MapPin className="w-6 h-6 text-success-400" />,
      bg: 'bg-success-500/10',
      border: 'border-success-500/20',
      link: perms.canViewBranches
        ? '/branches'
        : perms.canViewBilling
          ? '/invoices'
          : undefined,
    },
  ];

  const primaryQuickLink = perms.canManageUsers
    ? { to: '/users', label: 'Manage Users & Staff', icon: <ShieldCheck className="w-4 h-4" /> }
    : perms.canViewBilling
      ? { to: '/invoices', label: 'Open Jewellery Bills', icon: <Receipt className="w-4 h-4" /> }
      : perms.canViewCatalog
        ? { to: '/products', label: 'Manage Product Catalog', icon: <Package className="w-4 h-4" /> }
        : perms.canViewPurchase
          ? { to: '/purchase-inwards', label: 'Open Purchase Inward', icon: <PackagePlus className="w-4 h-4" /> }
          : perms.canViewBarcodeDept
            ? { to: '/barcode-dept', label: 'Open Barcode Dept', icon: <Barcode className="w-4 h-4" /> }
            : perms.canViewRates
              ? {
                  to: '/rates',
                  label: perms.canEditRates ? 'Update Live Rates' : 'View Live Rates',
                  icon: <TrendingUp className="w-4 h-4" />,
                }
              : null;

  return (
    <div className="pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-heading mb-1">Sara Gandevikar Jewellery Overview</h2>
          <p className="text-ink-400 text-sm">
            Signed in as <span className="text-heading font-semibold">{user?.name}</span> (
            <span className="text-gold-400 font-semibold">{perms.label}</span>)
            {user?.mobile ? ` • ${formatIndianPhone(user.mobile)}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {seesBusiness && (
            <label className="flex items-center gap-2 rounded-xl border border-fg/10 bg-surface py-2.5 pl-3.5 pr-2 text-sm font-semibold text-ink-200 transition focus-within:ring-1 focus-within:ring-info-500">
              <Calendar className="h-4 w-4 text-ink-400" />
              <span className="sr-only">Period</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))} className="cursor-pointer bg-surface text-sm font-semibold outline-none">
                {PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}
              </select>
            </label>
          )}
          {primaryQuickLink && (
            <Link
              to={primaryQuickLink.to}
              className="flex items-center gap-2 px-4 py-2.5 bg-info-600 hover:bg-info-700 text-on-color text-sm font-semibold rounded-xl transition"
            >
              {primaryQuickLink.icon}
              <span>{primaryQuickLink.label}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => clearAuth()}
            className="flex items-center gap-2 px-4 py-2.5 bg-fg/5 hover:bg-fg/10 border border-fg/10 text-ink-200 text-sm font-semibold rounded-xl transition"
          >
            <LogOut className="w-4 h-4 text-gold-400" />
            <span>Switch Role</span>
          </button>
        </div>
      </div>

      {seesBusiness && overview.isError && <LoadFailed again={() => void overview.refetch()} />}
      {seesBusiness && overview.isPending && <LoadingRows />}
      {figures && token && user && (
        <div aria-busy={overview.isPlaceholderData} className={lighter}>
          <TotalsRow data={figures} />
          <SalesRow data={figures} token={token} user={user} />
        </div>
      )}

      {!seesBusiness && <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {statCards.map((stat, i) => (
          <div
            key={i}
            className="bg-surface border border-fg/5 p-6 rounded-2xl relative overflow-hidden group hover:border-fg/10 transition-colors"
          >
            <div className={`w-12 h-12 rounded-xl ${stat.bg} ${stat.border} border flex items-center justify-center mb-6`}>
              {stat.icon}
            </div>

            <div>
              <p className="text-sm font-medium text-ink-400 mb-1">{stat.title}</p>
              <div className="flex items-end space-x-3">
                <h3 className="text-4xl font-bold text-heading">{loading ? '-' : stat.value}</h3>
              </div>
            </div>

            {stat.link && (
              <Link
                to={stat.link}
                className="absolute bottom-6 right-6 p-2 bg-fg/5 hover:bg-fg/10 rounded-lg transition-colors group-hover:translate-x-1 duration-200"
              >
                <ArrowRight className="w-5 h-5 text-ink-400" />
              </Link>
            )}
          </div>
        ))}
      </div>}

      {!loading && (
        <Suspense fallback={<div className="h-80" />}>
          <div className={`grid grid-cols-1 gap-6 mb-8 ${perms.canEditRates ? 'xl:grid-cols-2' : ''}`}>
            {perms.canEditRates && <GoldRateChart data={rateTrend} />}
            <ProductsByCategoryChart data={categoryData} />
          </div>
        </Suspense>
      )}

      {figures && user && (
        <div aria-busy={overview.isPlaceholderData} className={lighter}>
          <StockRow data={figures} user={user} />
        </div>
      )}
      <div className={`mb-8 grid grid-cols-1 gap-4 empty:hidden ${figures ? `md:grid-cols-2 xl:grid-cols-[1fr_1.15fr_1.2fr] ${lighter}` : 'max-w-md'}`}>
        <QuickActions user={user} />
        {figures && user && (
          <>
            <InsightsCard data={figures} />
            <AlertsCard alerts={figures.alerts} user={user} />
          </>
        )}
      </div>

      {productCards.length > 0 && (
        <section aria-label="Products in the business">
          <h3 className="text-base font-semibold text-heading mb-4">Products in the business</h3>
          <SummaryCards cards={productCards} />
        </section>
      )}

      {/* Role Permissions & Access Matrix */}
      <div className="bg-surface border border-fg/10 p-6 sm:p-8 rounded-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-fg/5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${perms.badgeClass}`}>
                {perms.label}
              </span>
              <span className="text-xs text-ink-400 font-mono">{perms.role}</span>
            </div>
            <p className="text-sm text-ink-300 mt-2">{perms.scopeSummary}</p>
          </div>
          {user?.assignedBranches && user.assignedBranches.length > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-gold-500/10 border border-gold-500/20 text-xs text-gold-300">
              Assigned Branch:{' '}
              <span className="font-bold">
                {user.assignedBranches.map((b) => `${b.name} (${b.code})`).join(', ')}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-canvas border border-success-500/20 rounded-xl p-5">
            <h3 className="text-sm font-bold text-success-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Allowed Capabilities
            </h3>
            <ul className="space-y-2.5 text-sm text-ink-200">
              {perms.allowedCapabilities.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-success-400 mt-0.5">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-canvas border border-rose-500/20 rounded-xl p-5">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Lock className="w-4 h-4" /> Restricted by RBAC
            </h3>
            {perms.restrictedCapabilities.length === 0 ? (
              <p className="text-sm text-ink-400">
                No module restrictions — Super Admin has full access across all branches and configuration.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm text-ink-300">
                {perms.restrictedCapabilities.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <span className="text-rose-400 mt-0.5">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
