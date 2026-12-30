import { lazy, Suspense, useEffect } from 'react';
import {
  Calculator,
  Package,
  LayoutDashboard,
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
import { Routes, Route, Navigate } from 'react-router-dom';
import { ProductExcel } from './components/product-excel/ProductExcel';
import Login from './pages/Login';
import { ThemeToggle } from './components/ThemeToggle';
import { UserMenu } from './components/UserMenu';
import { MenuLink, MenuToggle } from './components/Menu';
import { AskDialog } from './components/AskDialog';
import { SignInAgain } from './components/SignInAgain';
import { Notices } from './components/Notices';
import { useAuthStore } from './store/authStore';
import { useMenuStore } from './store/menuStore';
import { getRolePermissionSpec } from './config/rolePermissions';
import { API_BASE } from './utils/api';
import { WEBSITE_CONTENT_ROLES, WEBSITE_INQUIRY_ROLES } from './pages/website/websiteConfig';

// Pages are loaded on demand so the first screen does not download the whole admin panel.
const LiveRates = lazy(() => import('./pages/LiveRates'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Categories = lazy(() => import('./pages/Categories'));
const Collections = lazy(() => import('./pages/Collections'));
const Recommendations = lazy(() => import('./pages/Recommendations'));
const Branches = lazy(() => import('./pages/Branches'));
const Products = lazy(() => import('./pages/Products'));
const ProductForm = lazy(() => import('./pages/ProductForm'));
const ProductBulkForm = lazy(() => import('./pages/ProductBulkForm'));
const SchemeReports = lazy(() => import('./pages/SchemeReports'));
const Users = lazy(() => import('./pages/Users'));
const Customers = lazy(() => import('./pages/Customers'));
const Invoices = lazy(() => import('./pages/Invoices'));
const Profile = lazy(() => import('./pages/Profile'));
const Settings = lazy(() => import('./pages/Settings'));
const WebsiteContent = lazy(() => import('./pages/WebsiteContent'));
const BlogArticle = lazy(() => import('./pages/BlogArticle'));
const PricingRules = lazy(() => import('./pages/PricingRules'));
const Masters = lazy(() => import('./pages/Masters'));
const PurchaseInwards = lazy(() => import('./pages/PurchaseInwards'));
const BarcodeDept = lazy(() => import('./pages/BarcodeDept'));
const SellingCounter = lazy(() => import('./pages/SellingCounter'));
const StockLedger = lazy(() => import('./pages/StockLedger'));


function App() {
  const { token, user, setUser, clearAuth } = useAuthStore();
  const smallMenu = useMenuStore((m) => m.small);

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

  return (
    <div className="h-screen bg-canvas text-body font-sans text-[14px] flex overflow-hidden">
      {/* Sidebar */}
      <aside
        id="menu"
        aria-label="Menu"
        className={`${smallMenu ? 'w-(--sara-aside-width-small)' : 'w-(--sara-aside-width)'} shrink-0 overflow-hidden text-(length:--sara-aside-font-size) bg-surface border-r border-fg/5 flex flex-col transition-all`}
      >
        <div className={`h-16 shrink-0 flex items-center border-b border-fg/5 ${smallMenu ? 'justify-center' : 'px-6'}`}>
          <div className={`flex items-center ${smallMenu ? '' : 'space-x-3'}`}>
            <div className="w-9 h-9 shrink-0 rounded-lg bg-gradient-to-br from-gold-400 to-gold-600 flex items-center justify-center">
              <span className="text-on-accent font-bold text-[18px]">S</span>
            </div>
            <h1 className={smallMenu ? 'sr-only' : 'text-[20px] font-semibold tracking-tight text-heading whitespace-nowrap'}>
              SARA <span className="text-ink-400 font-normal">CMS</span>
            </h1>
          </div>
        </div>

        {/* A scroll bar would take half the width of the small menu; the wheel still scrolls it */}
        <nav className={`flex-1 px-2 py-2 space-y-2 overflow-y-auto ${smallMenu ? '[scrollbar-width:none]' : ''}`}>
          <MenuLink to="/" icon={LayoutDashboard} label="Dashboard & Role View" />

          {perms.canViewRates && (
            <MenuLink to="/rates" icon={TrendingUp} label={perms.canEditRates ? 'Live Rates' : 'Live Rates (View)'} />
          )}

          {(perms.canEditRates || perms.canApprovePricing) && (
            <MenuLink to="/pricing-rules" icon={Calculator} label="Pricing Rules" />
          )}

          {perms.canViewPurchase && (
            <MenuLink to="/purchase-inwards" icon={PackagePlus} label="Purchase Inward" />
          )}

          {perms.canViewBarcodeDept && (
            <MenuLink to="/barcode-dept" icon={Barcode} label="Barcode Dept" />
          )}

          {perms.canViewCatalog && (
            <>
              <MenuLink to="/products" icon={Package} label="Products" />

              <MenuLink to="/categories" icon={Grid} label="Categories" />

              <MenuLink to="/collections" icon={Grid} label="Collections" />

              <MenuLink to="/recommendations" icon={Sparkles} label="Recommendations" />
            </>
          )}

          {perms.canViewSellingCounter && (
            <MenuLink to="/selling-counter" icon={Store} label="Selling Counter" />
          )}

          {perms.canViewBilling && (
            <MenuLink to="/invoices" icon={Receipt} label="Jewellery Bills" />
          )}

          {perms.canViewSchemes && (
            <MenuLink to="/schemes" icon={Coins} label="Jewellery Schemes" gold />
          )}

          {perms.canViewStockLedger && (
            <MenuLink to="/stock-ledger" icon={Layers} label="Stock & Trace" />
          )}

          {perms.canManageMasters && (
            <MenuLink to="/masters" icon={Truck} label="Suppliers & Counters" />
          )}

          {canAccessCustomers && (
            <MenuLink to="/customers" icon={UsersIcon} label={perms.canViewCustomers360 ? 'Customers & 360°' : 'Customers & Requests'} />
          )}

          {perms.canManageUsers && (
            <MenuLink to="/users" icon={UserCog} label="Users & Staff" />
          )}

          {perms.canViewBranches && (
            <MenuLink to="/branches" icon={MapPin} label="Branches" />
          )}

          {canOpenWebsite && (
            <MenuLink to="/website" icon={Globe} label="Website" />
          )}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative bg-canvas">
        {/* Top Header: layer 30 keeps it above the scrolling page and the table headers (20),
            below lists that open over the page (40) and pop-up windows (50). */}
        <header className="h-16 flex items-center justify-between gap-3 pl-3 pr-4 sm:pl-4 sm:pr-8 border-b border-fg/5 sticky top-0 z-30 bg-canvas/80 backdrop-blur-md">
          <MenuToggle />
          {/* Not on a phone, so that the account menu fits; Profile shows the role and branches there */}
          <div className="hidden sm:flex items-center gap-2 flex-wrap min-w-0">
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

          <div className="flex items-center space-x-4 shrink-0 ml-auto">
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>

        {/* Content Area: no layer of its own, so it scrolls under the top header */}
        <div className="p-6 relative">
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
              path="/products/bulk"
              element={perms.canViewCatalog ? <ProductBulkForm /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products/edit/:id"
              element={perms.canViewCatalog ? <ProductForm /> : <Navigate to="/" replace />}
            />
            <Route
              path="/products/import"
              element={
                perms.canViewCatalog ? <ProductExcel /> : <Navigate to="/" replace />
              }
            />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/website" element={canOpenWebsite ? <WebsiteContent /> : <Navigate to="/" replace />} />
            <Route path="/website/blog/:id" element={WEBSITE_CONTENT_ROLES.includes(role) ? <BlogArticle /> : <Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </div>
      </main>
      <Notices />
      <AskDialog />
      <SignInAgain />
    </div>
  );
}

export default App;
