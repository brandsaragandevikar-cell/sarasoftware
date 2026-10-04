import { Package, LayoutDashboard, Settings, LogOut, TrendingUp, Grid, MapPin } from 'lucide-react';
import { NavLink, Routes, Route, Navigate } from 'react-router-dom';
import { ProductUploader } from './components/ProductUploader';
import LiveRates from './pages/LiveRates';
import Dashboard from './pages/Dashboard';
import Categories from './pages/Categories';
import Collections from './pages/Collections';
import Branches from './pages/Branches';
import Products from './pages/Products';
import ProductForm from './pages/ProductForm';
import Login from './pages/Login';
import { useAuthStore } from './store/authStore';

function App() {
  const { token, setToken } = useAuthStore();

  if (!token) {
    return <Login />;
  }

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center space-x-3 px-4 py-3 rounded-xl transition-colors ${isActive
      ? 'bg-indigo-500/10 text-indigo-400'
      : 'text-gray-400 hover:text-white hover:bg-white/5'
    }`;

  const handleSignOut = () => {
    setToken('');
  };

  return (
    <div className="h-screen bg-sara-dark text-sara-text font-sans flex overflow-hidden">

      {/* Sidebar */}
      <aside className="w-72 bg-[#141414] border-r border-white/5 flex flex-col transition-all">
        <div className="h-16 flex items-center px-6 border-b border-white/5">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center">
              <span className="text-black font-bold text-xl">S</span>
            </div>
            <h1 className="text-xl font-bold tracking-wider text-white">SARA <span className="text-gray-500 font-normal">CMS</span></h1>
          </div>
        </div>

        <nav className="flex-1 px-4 py-8 space-y-2">
          <NavLink to="/" className={navLinkClass}>
            <LayoutDashboard className="w-5 h-5" />
            <span className="font-medium">Dashboard</span>
          </NavLink>

          <NavLink to="/rates" className={navLinkClass}>
            <TrendingUp className="w-5 h-5" />
            <span className="font-medium">Live Rates</span>
          </NavLink>

          <NavLink to="/categories" className={navLinkClass}>
            <Grid className="w-5 h-5" />
            <span className="font-medium">Categories</span>
          </NavLink>

          <NavLink to="/collections" className={navLinkClass}>
            <Grid className="w-5 h-5" />
            <span className="font-medium">Collections</span>
          </NavLink>

          <NavLink to="/products" className={navLinkClass}>
            <Package className="w-5 h-5" />
            <span className="font-medium">Products</span>
          </NavLink>

          <NavLink to="/branches" className={navLinkClass}>
            <MapPin className="w-5 h-5" />
            <span className="font-medium">Branches</span>
          </NavLink>

          <NavLink to="/settings" className={navLinkClass}>
            <Settings className="w-5 h-5" />
            <span className="font-medium">Settings</span>
          </NavLink>
        </nav>

        <div className="p-4 border-t border-white/5">
          <button
            onClick={handleSignOut}
            className="flex items-center space-x-3 px-4 py-3 w-full text-gray-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-colors"
          >
            <LogOut className="w-5 h-5" />
            <span className="font-medium">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden relative bg-[#0a0a0a]">

        {/* Top Header */}
        <header className="h-16 flex items-center justify-end px-8 border-b border-white/5 sticky top-0 z-10 bg-[#0a0a0a]/80 backdrop-blur-md">
          <div className="flex items-center space-x-6">
            <div className="w-10 h-10 rounded-full bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold">A</div>
          </div>
        </header>

        {/* Content Area */}
        <div className="p-6 relative z-10">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/rates" element={<LiveRates />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/collections" element={<Collections />} />
            <Route path="/branches" element={<Branches />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/new" element={<ProductForm />} />
            <Route path="/products/edit/:id" element={<ProductForm />} />
            <Route path="/products/import" element={
              <>
                <div className="mb-8">
                  <h3 className="text-xl text-gray-400">Bulk Operations</h3>
                </div>
                <div className="flex justify-center mt-12">
                  <ProductUploader />
                </div>
              </>
            } />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default App;
