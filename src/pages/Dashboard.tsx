import { useState, useEffect } from 'react';
import { Package, MapPin, Grid, BarChart3, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function Dashboard() {
  const { token } = useAuthStore();
  const [stats, setStats] = useState({
    products: 0,
    categories: 0,
    branches: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const headers = { 'Authorization': `Bearer ${token}` };
        const [productsRes, categoriesRes, branchesRes] = await Promise.all([
          fetch('http://localhost:3000/api/admin/products', { headers }).catch(() => null),
          fetch('http://localhost:3000/api/categories').catch(() => null),
          fetch('http://localhost:3000/api/branches').catch(() => null),
        ]);

        const [products, categories, branches] = await Promise.all([
          productsRes ? productsRes.json() : [],
          categoriesRes ? categoriesRes.json() : [],
          branchesRes ? branchesRes.json() : [],
        ]);

        let productArray = [];
        if (Array.isArray(products)) productArray = products;
        else if (Array.isArray(products.data)) productArray = products.data;
        else if (products.data && Array.isArray(products.data.data)) productArray = products.data.data;

        const activeCount = productArray.filter((p: any) => p.status === 'ACTIVE').length;

        setStats({
          products: activeCount,
          categories: Array.isArray(categories) ? categories.length : (categories?.data?.length || 0),
          branches: Array.isArray(branches) ? branches.length : (branches?.data?.length || 0),
        });
      } catch (e) {
        console.error('Error fetching stats:', e);
      } finally {
        setLoading(false);
      }
    };

    if (token) {
      fetchStats();
    }
  }, [token]);

  const statCards = [
    {
      title: 'Active Products',
      value: stats.products,
      icon: <Package className="w-6 h-6 text-indigo-400" />,
      bg: 'bg-indigo-500/10',
      border: 'border-indigo-500/20',
      link: '/products',
    },
    {
      title: 'Categories',
      value: stats.categories,
      icon: <Grid className="w-6 h-6 text-pink-400" />,
      bg: 'bg-pink-500/10',
      border: 'border-pink-500/20',
      link: '/categories',
    },
    {
      title: 'Store Branches',
      value: stats.branches,
      icon: <MapPin className="w-6 h-6 text-emerald-400" />,
      bg: 'bg-emerald-500/10',
      border: 'border-emerald-500/20',
      link: '/branches',
    },
  ];

  return (
    <div className="max-w-6xl mx-auto pb-8">
      <div className="mb-10">
        <h2 className="text-3xl font-bold text-white mb-2">Overview</h2>
        <p className="text-gray-400">Welcome to your store management dashboard.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12">
        {statCards.map((stat, i) => (
          <div key={i} className="bg-[#141414] border border-white/5 p-6 rounded-2xl relative overflow-hidden group hover:border-white/10 transition-colors">
            <div className={`w-12 h-12 rounded-xl ${stat.bg} ${stat.border} border flex items-center justify-center mb-6`}>
              {stat.icon}
            </div>
            
            <div>
              <p className="text-sm font-medium text-gray-400 mb-1">{stat.title}</p>
              <div className="flex items-end space-x-3">
                <h3 className="text-4xl font-bold text-white">
                  {loading ? '-' : stat.value}
                </h3>
              </div>
            </div>

            <Link to={stat.link} className="absolute bottom-6 right-6 p-2 bg-white/5 hover:bg-white/10 rounded-lg transition-colors group-hover:translate-x-1 duration-200">
              <ArrowRight className="w-5 h-5 text-gray-400" />
            </Link>
          </div>
        ))}
      </div>

      {/* Activity Chart Placeholder */}
      <div className="bg-[#141414] border border-white/5 p-8 rounded-2xl">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h3 className="text-xl font-bold text-white">System Health</h3>
            <p className="text-sm text-gray-400 mt-1">API Connections are optimal</p>
          </div>
          <div className="p-3 bg-emerald-500/10 rounded-xl">
            <BarChart3 className="w-6 h-6 text-emerald-400" />
          </div>
        </div>
        <div className="h-64 bg-[#0a0a0a] rounded-xl border border-white/5 flex flex-col items-center justify-center">
           <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mb-4">
              <div className="w-3 h-3 rounded-full bg-emerald-400 animate-pulse" />
           </div>
           <p className="text-emerald-400 font-medium">All Systems Operational</p>
        </div>
      </div>
    </div>
  );
}
