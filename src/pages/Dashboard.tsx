import { useState, useEffect } from 'react';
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
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { useSyncedBranches } from '../store/branchStore';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { formatIndianPhone } from '../utils/phone';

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

  const [stats, setStats] = useState({
    products: 0,
    categories: 0,
    rates: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchStats = async () => {
      try {
        const headers = { Authorization: `Bearer ${token}` };
        const [productsRes, categoriesRes, ratesRes] = await Promise.all([
          perms.canViewCatalog
            ? fetch('http://localhost:3000/api/admin/products?limit=10000', { headers }).catch(() => null)
            : fetch('http://localhost:3000/api/products?limit=10000').catch(() => null),
          fetch('http://localhost:3000/api/categories').catch(() => null),
          fetch('http://localhost:3000/api/rates').catch(() => null),
        ]);

        const [products, categories, rates] = await Promise.all([
          productsRes ? productsRes.json().catch(() => []) : [],
          categoriesRes ? categoriesRes.json().catch(() => []) : [],
          ratesRes ? ratesRes.json().catch(() => []) : [],
        ]);

        let productArray: Array<{ status?: string }> = [];
        if (Array.isArray(products)) productArray = products;
        else if (Array.isArray(products?.data)) productArray = products.data;
        else if (products?.data && Array.isArray(products.data.data)) productArray = products.data.data;

        const activeCount = productArray.filter((p) => (p.status ?? 'ACTIVE') === 'ACTIVE').length;
        const categoriesList = Array.isArray(categories) ? categories : categories?.data || [];
        const ratesList = Array.isArray(rates) ? rates : rates?.data || [];

        if (active) {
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
  }, [token, perms.canViewCatalog]);

  const statCards: StatCard[] = [
    {
      title: 'Active Products',
      value: stats.products,
      icon: <Package className="w-6 h-6 text-indigo-400" />,
      bg: 'bg-indigo-500/10',
      border: 'border-indigo-500/20',
      link: perms.canViewCatalog ? '/products' : undefined,
    },
    {
      title: perms.canViewRates ? 'Live Bullion Rates' : 'Categories',
      value: perms.canViewRates ? stats.rates : stats.categories,
      icon: perms.canViewRates ? (
        <TrendingUp className="w-6 h-6 text-amber-400" />
      ) : (
        <Grid className="w-6 h-6 text-pink-400" />
      ),
      bg: perms.canViewRates ? 'bg-amber-500/10' : 'bg-pink-500/10',
      border: perms.canViewRates ? 'border-amber-500/20' : 'border-pink-500/20',
      link: perms.canViewRates ? '/rates' : perms.canViewCatalog ? '/categories' : undefined,
    },
    {
      title: 'Store Branches',
      value: branches.length,
      icon: <MapPin className="w-6 h-6 text-emerald-400" />,
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/20',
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
    <div className="max-w-6xl mx-auto pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-[20px] font-semibold text-white mb-1">Role & Permission Overview</h2>
          <p className="text-gray-400 text-sm">
            Signed in as <span className="text-white font-semibold">{user?.name}</span> (
            <span className="text-yellow-400 font-semibold">{perms.label}</span>)
            {user?.mobile ? ` • ${formatIndianPhone(user.mobile)}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {primaryQuickLink && (
            <Link
              to={primaryQuickLink.to}
              className="flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition"
            >
              {primaryQuickLink.icon}
              <span>{primaryQuickLink.label}</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => clearAuth()}
            className="flex items-center gap-2 px-4 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-200 text-sm font-semibold rounded-xl transition"
          >
            <LogOut className="w-4 h-4 text-yellow-400" />
            <span>Switch Role</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
        {statCards.map((stat, i) => (
          <div
            key={i}
            className="bg-[#141414] border border-white/5 p-6 rounded-2xl relative overflow-hidden group hover:border-white/10 transition-colors"
          >
            <div className={`w-12 h-12 rounded-xl ${stat.bg} ${stat.border} border flex items-center justify-center mb-6`}>
              {stat.icon}
            </div>

            <div>
              <p className="text-sm font-medium text-gray-400 mb-1">{stat.title}</p>
              <div className="flex items-end space-x-3">
                <h3 className="text-4xl font-bold text-white">{loading ? '-' : stat.value}</h3>
              </div>
            </div>

            {stat.link && (
              <Link
                to={stat.link}
                className="absolute bottom-6 right-6 p-2 bg-white/5 hover:bg-white/10 rounded-lg transition-colors group-hover:translate-x-1 duration-200"
              >
                <ArrowRight className="w-5 h-5 text-gray-400" />
              </Link>
            )}
          </div>
        ))}
      </div>

      {/* Role Permissions & Access Matrix */}
      <div className="bg-[#141414] border border-white/10 p-6 sm:p-8 rounded-2xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/5">
          <div>
            <div className="flex items-center gap-2.5">
              <span className={`px-3 py-1 rounded-full text-xs font-bold border ${perms.badgeClass}`}>
                {perms.label}
              </span>
              <span className="text-xs text-gray-400 font-mono">{perms.role}</span>
            </div>
            <p className="text-sm text-gray-300 mt-2">{perms.scopeSummary}</p>
          </div>
          {user?.assignedBranches && user.assignedBranches.length > 0 && (
            <div className="px-3.5 py-2 rounded-xl bg-yellow-500/10 border border-yellow-500/20 text-xs text-yellow-300">
              Assigned Branch:{' '}
              <span className="font-bold">
                {user.assignedBranches.map((b) => `${b.name} (${b.code})`).join(', ')}
              </span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-[#0a0a0a] border border-emerald-500/20 rounded-xl p-5">
            <h3 className="text-sm font-bold text-emerald-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Allowed Capabilities
            </h3>
            <ul className="space-y-2.5 text-sm text-gray-200">
              {perms.allowedCapabilities.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="text-emerald-400 mt-0.5">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-[#0a0a0a] border border-rose-500/20 rounded-xl p-5">
            <h3 className="text-sm font-bold text-rose-400 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Lock className="w-4 h-4" /> Restricted by RBAC
            </h3>
            {perms.restrictedCapabilities.length === 0 ? (
              <p className="text-sm text-gray-400">
                No module restrictions — Super Admin has full access across all branches and configuration.
              </p>
            ) : (
              <ul className="space-y-2.5 text-sm text-gray-300">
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
