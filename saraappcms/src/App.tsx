import { lazy, Suspense, useEffect } from 'react';
import {
  Calculator,
  Package,
  LayoutDashboard,
  Settings as SettingsIcon,
  LogOut,
  TrendingUp,
  Grid,
  MapPin,
  Sparkles,
  Coins,
  UserCog,
  Users as UsersIcon,
  Receipt,
  ShieldCheck,
  PackagePlus,
  Barcode,
  Store,
  Layers,
  Truck,
  Globe,
} from 'lucide-react';
import { NavLink, Routes, Route, Navigate } from 'react-router-dom';
import { ProductUploader } from './components/ProductUploader';
import Login from './pages/Login';
import { ThemeToggle } from './components/ThemeToggle';
import { useAuthStore } from './store/authStore';
import { getRolePermissionSpec } from './config/rolePermissions';
import { API_BASE } from './utils/api';
import { WEBSITE_INQUIRY_ROLES } from './pages/website/websiteConfig';

// Pages are loaded on demand so the first screen does not download the whole admin panel.
const LiveRates = lazy(() => import('./pages/LiveRates'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Categories = lazy(() => import('./pages/Categories'));
const Collections = lazy(() => import('./pages/Collections'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const Branches = lazy(() => import('./pages/Branches'));
const Products = lazy(() => import('./pages/Products'));
const ProductForm = lazy(() => import('./pages/ProductForm'));
const SchemeReports = lazy(() => import('./pages/SchemeReports'));
const Users = lazy(() => import('./pages/Users'));
const Customers = lazy(() => import('./pages/Customers'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Settings = lazy(() => import('./pages/Settings'));
const WebsiteContent = lazy(() => import('./pages/WebsiteContent'));
const PricingRules = lazy(() => import('./pages/PricingRules'));
const Masters = lazy(() => import('./pages/Masters'));
const PurchaseInwards = lazy(() => import('./pages/PurchaseInwards'));
const BarcodeDept = lazy(() => import('./pages/BarcodeDept'));
const SellingCounter = lazy(() => import('./pages/SellingCounter'));
const StockLedger = lazy(() => import('./pages/StockLedger'));


function App() {
  const { token, user, setUser, clearAuth } = useAuthStore();

  useEffect(() => {
    if (user?.role === 'CUSTOMER') {
      clearAuth();
      return;
    }
    if (token) {
      fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      })
        .then((res) => {
          if (res.status === 401 || res.status === 403) {
            clearAuth();
            return null;
          }
          return res.ok ? res.json() : null;
        })
        .then((payload) => {
          const me = payload?.data || payload;
          if (me && me.id) {
            if (me.role === 'CUSTOMER') {
              clearAuth();
            } else {
              setUser(me);
            }
          }
        })
        .catch(() => undefined);
    }
  }, [token, user?.role, setUser, clearAuth]);

  if (!token) {
    return <Login />;
  }

  const role = user?.role || 'VIEWER';
  const perms = getRolePermissionSpec(role);
  const hasSpecialDayBilling =
    role === 'SALES_EXECUTIVE' && Boolean(user?.specialPermissions?.includes('SPECIAL_DAY_BILLING'));
  // Website content: admins + product managers; managers see the inquiries inbox only.
  const canOpenWebsite = WEBSITE_INQUIRY_ROLES.includes(role);
  const canAccessCustomers =
    perms.canViewCustomers360 || role === 'CASHIER' || role === 'MANAGER' || hasSpecialDayBilling;

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center space-x-3 px-3.5 py-2.5 rounded-lg transition-colors ${isActive
      ? 'bg-info-500/10 text-info-400'
      : 'text-ink-400 hover:text-heading hover:bg-fg/5'
    }`;

  const handleSignOut = () => {
    clearAuth();
  };

  const initials = (user?.name || 'User')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <div className="h-screen bg-canvas text-body font-sans text-[14px] flex overflow-hidden">
      {/* Sidebar */}
      <aside className="w-(--sara-aside-width) shrink-0 text-(length:--sara-aside-font-size) bg-surface border-r border-fg/5 flex flex-col transition-all">
        <div className="h-16 flex items-center px-6 border-b border-fg/5">
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 flex items-center justify-center">
              <span className="text-on-accent font-bold text-[18px]">S</span>
            </div>
            <h1 className="text-[20px] font-semibold tracking-tight text-heading">
              SARA <span className="text-ink-400 font-normal">CMS</span>
            </h1>
          </div>
        </div>

        <nav className="flex-1 px-2 py-2 space-y-2 overflow-y-auto">
          <NavLink to="/" className={navLinkClass}>
            <LayoutDashboard className="w-5 h-5" />
            <span className="font-medium">Dashboard &amp; Role View</span>
          </NavLink>

          {perms.canViewRates && (
            <NavLink to="/rates" className={navLinkClass}>
              <TrendingUp className="w-5 h-5" />
              <span className="font-medium">
                Live Rates {!perms.canEditRates ? '(View)' : ''}
              </span>
            </NavLink>
          )}

          {(perms.canEditRates || perms.canApprovePricing) && (
            <NavLink to="/pricing-rules" className={navLinkClass}>
              <Calculator className="w-5 h-5" />
              <span className="font-medium">Pricing Rules</span>
            </NavLink>
          )}

          {perms.canViewPurchase && (
            <NavLink to="/purchase-inwards" className={navLinkClass}>
              <PackagePlus className="w-5 h-5" />
              <span className="font-medium">Purchase Inward</span>
            </NavLink>
          )}

          {perms.canViewBarcodeDept && (
            <NavLink to="/barcode-dept" className={navLinkClass}>
              <Barcode className="w-5 h-5" />
              <span className="font-medium">Barcode Dept</span>
            </NavLink>
          )}

          {perms.canViewCatalog && (
            <>
              <NavLink to="/products" className={navLinkClass}>
                <Package className="w-5 h-5" />
                <span className="font-medium">Products</span>
              </NavLink>

              <NavLink to="/categories" className={navLinkClass}>
                <Grid className="w-5 h-5" />
                <span className="font-medium">Categories</span>
              </NavLink>

              <NavLink to="/collections" className={navLinkClass}>
                <Grid className="w-5 h-5" />
                <span className="font-medium">Collections</span>
              </NavLink>

              <NavLink to="/recommendations" className={navLinkClass}>
                <Sparkles className="w-5 h-5" />
                <span className="font-medium">Recommendations</span>
              </NavLink>
            </>
          )}

          {perms.canViewSellingCounter && (
            <NavLink to="/selling-counter" className={navLinkClass}>
              <Store className="w-5 h-5" />
              <span className="font-medium">Selling Counter</span>
            </NavLink>
          )}

          {perms.canViewBilling && (
            <NavLink to="/invoices" className={navLinkClass}>
              <Receipt className="w-5 h-5" />
              <span className="font-medium">Jewellery Bills</span>
            </NavLink>
          )}

          {perms.canViewSchemes && (
            <NavLink to="/schemes" className={navLinkClass}>
              <Coins className="w-5 h-5 text-gold-400" />
              <span className="font-medium text-gold-400">Jewellery Schemes</span>
            </NavLink>
          )}

          {perms.canViewStockLedger && (
            <NavLink to="/stock-ledger" className={navLinkClass}>
              <Layers className="w-5 h-5" />
              <span className="font-medium">Stock &amp; Trace</span>
            </NavLink>
          )}

          {perms.canManageMasters && (
            <NavLink to="/masters" className={navLinkClass}>
              <Truck className="w-5 h-5" />
              <span className="font-medium">Suppliers &amp; Counters</span>
            </NavLink>
          )}

          {canAccessCustomers && (
            <NavLink to="/customers" className={navLinkClass}>
              <UsersIcon className="w-5 h-5" />
              <span className="font-medium">
                {perms.canViewCustomers360 ? 'Customers & 360°' : 'Customers & Requests'}
              </span>
            </NavLink>
          )}

          {perms.canManageUsers && (
            <NavLink to="/users" className={navLinkClass}>
              <UserCog className="w-5 h-5" />
              <span className="font-medium">Users &amp; Staff</span>
            </NavLink>
          )}

          {perms.canViewBranches && (
            <NavLink to="/branches" className={navLinkClass}>
              <MapPin className="w-5 h-5" />
              <span className="font-medium">Branches</span>
            </NavLink>
          )}

          {canOpenWebsite && (
            <NavLink to="/website" className={navLinkClass}>
              <Globe className="w-5 h-5" />
              <span className="font-medium">Website</span>
            </NavLink>
          )}

          <NavLink to="/settings" className={navLinkClass}>
            <SettingsIcon className="w-5 h-5" />
            <span className="font-medium">Settings</span>
          </NavLink>
        </nav>

        <div className="p-2 border-t border-fg/5">
          <button
            onClick={handleSignOut}
            className="flex items-center space-x-3 px-4 py-3 w-full text-ink-400 hover:text-danger-400 hover:bg-danger-500/10 rounded-xl transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">Sign Out / Switch Role</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative bg-canvas">
        {/* Top Header */}
        <header className="h-16 flex items-center justify-between px-8 border-b border-fg/5 sticky top-0 z-10 bg-canvas/80 backdrop-blur-md">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${perms.badgeClass}`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{perms.label}</span>
            </span>
            {user?.assignedBranches && user.assignedBranches.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-fg/5 border border-fg/10 text-ink-300">
                <MapPin className="w-3 h-3 text-gold-400" />
                <span>
                  {user.assignedBranches.map((b) => `${b.name} (${b.code})`).join(', ')}
                </span>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-4">
            <ThemeToggle />
            {user && (
              <div className="text-right hidden sm:block">
                <p className="text-sm font-semibold text-heading">{user.name}</p>
                <p className="text-[11px] text-ink-400 font-mono">
                  {user.employee_code || user.mobile || user.email}
                </p>
              </div>
            )}
            <div className="w-10 h-10 rounded-full bg-info-500/20 border border-info-500/30 flex items-center justify-center text-info-400 font-bold">
              {initials || 'U'}
            </div>
          </div>
        </header>

        {/* Content Area */}
        <div className="p-6 relative z-10">
          <Suspense
            fallback={
              <div className="flex items-center justify-center py-24 text-ink-400 text-sm">Loading…</div>
            }
          >
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/rates"
              element={perms.canViewRates ? <LiveRates /> : <Navigate to="/" replace />}
            />
            <Route
              path="/pricing-rules"
              element={perms.canEditRates || perms.canApprovePricing ? <PricingRules /> : <Navigate to="/" replace />}
            />
            <Route
              path="/categories"
              element={perms.canViewCatalog ? <Categories /> : <Navigate to="/" replace />}
            />
            <Route
              path="/collections"
              element={perms.canViewCatalog ? <Collections /> : <Navigate to="/" replace />}
            />
            <Route
              path="/recommendations"
              element={perms.canViewCatalog ? <Recommendations /> : <Navigate to="/" replace />}
            />
            <Route
              path="/branches"
              element={perms.canViewBranches ? <Branches /> : <Navigate to="/" replace />}
            />
            <Route
              path="/users"
              element={perms.canManageUsers ? <Users /> : <Navigate to="/" replace />}
            />
            <Route
              path="/customers"
              element={canAccessCustomers ? <Customers /> : <Navigate to="/" replace />}
            />
            <Route
              path="/invoices"
              element={perms.canViewBilling ? <Invoices /> : <Navigate to="/" replace />}
            />
            <Route
              path="/purchase-inwards"
              element={perms.canViewPurchase ? <PurchaseInwards /> : <Navigate to="/" replace />}
            />
            <Route
              path="/barcode-dept"
              element={perms.canViewBarcodeDept ? <BarcodeDept /> : <Navigate to="/" replace />}
            />
            <Route
              path="/selling-counter"
              element={perms.canViewSellingCounter ? <SellingCounter /> : <Navigate to="/" replace />}
            />
            <Route
              path="/stock-ledger"
              element={perms.canViewStockLedger ? <StockLedger /> : <Navigate to="/" replace />}
            />
            <Route
              path="/masters"
              element={perms.canManageMasters ? <Masters /> : <Navigate to="/" replace />}
            />
            <Route
              path="/schemes"
              element={perms.canViewSchemes ? <SchemeReports /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products"
              element={perms.canViewCatalog ? <Products /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products/new"
              element={perms.canViewCatalog ? <ProductForm /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products/edit/:id"
              element={perms.canViewCatalog ? <ProductForm /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products/import"
              element={
                perms.canViewCatalog ? (
                  <>
                    <div className="mb-8">
                      <h3 className="text-xl text-ink-400">Bulk Operations</h3>
                    </div>
                    <div className="flex justify-center mt-12">
                      <ProductUploader />
                    </div>
                  </>
                ) : (
                  <Navigate to="/" replace />
                )
              }
            />
            <Route path="/settings" element={<Settings />} />
            <Route path="/website" element={canOpenWebsite ? <WebsiteContent /> : <Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </div>
      </main>
    </div>
  );
}

export default App;
