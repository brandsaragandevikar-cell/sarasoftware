import { useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { ROLE_PERMISSION_LIST, type RolePermissionSpec } from '../config/rolePermissions';
import { normalizeIndianPhone } from '../utils/phone';
import { Lock, Mail, Loader2, AlertCircle, ShieldCheck } from 'lucide-react';
import { API_BASE } from '../utils/api';
import { PasswordInput } from '../components/PasswordInput';


export default function Login() {
  const setAuth = useAuthStore((state) => state.setAuth);

  const [selectedDemoRole, setSelectedDemoRole] = useState<RolePermissionSpec | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectDemoRole = (spec: RolePermissionSpec) => {
    setSelectedDemoRole(spec);
    setIdentifier(spec.demoIdentifier);
    setPassword(spec.demoSecret);
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const trimmedIdentifier = identifier.trim();
      const loginIdentifier =
        !trimmedIdentifier.includes('@') && /[0-9]{10}/.test(trimmedIdentifier.replace(/[^0-9]/g, ''))
          ? normalizeIndianPhone(trimmedIdentifier)
          : trimmedIdentifier;

      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginIdentifier, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.message || 'Invalid credentials');
      }

      const payload = data.data || data;
      const token = payload.access_token;
      const user = payload.user || null;

      if (token) {
        setAuth(token, user);
      } else {
        throw new Error('Failed to retrieve access token');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] flex items-center justify-center p-4 relative overflow-hidden">
      <div className="w-full max-w-md bg-[#141414] border border-white/10 rounded-2xl p-6 sm:p-8 relative z-10 shadow-2xl">
        <div className="flex justify-center mb-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-yellow-400 to-yellow-600 flex items-center justify-center shadow-lg">
            <span className="text-black font-bold text-[20px]">S</span>
          </div>
        </div>

        <div className="text-center mb-6">
          <h2 className="text-[20px] font-semibold text-white mb-1 tracking-tight">
            SARA <span className="font-normal text-gray-400">CMS</span>
          </h2>
          <p className="text-gray-400 text-[14px]">
            Sign in to manage your showroom and test role permissions.
          </p>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/20 px-3.5 py-2.5 rounded-lg mb-4 flex items-start space-x-2.5 text-red-400">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <p className="text-[14px]">{error}</p>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[14px] font-medium text-gray-300 mb-1.5">
              Mobile Number or Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Mail className="h-4 w-4 text-gray-500" />
              </div>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full h-10 bg-[#0a0a0a] border border-white/10 rounded-lg pl-9 text-[14px] text-white focus:outline-none focus:border-indigo-500 transition-colors placeholder-gray-500"
                placeholder="+91 98980 45120 or admin@sara.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-[14px] font-medium text-gray-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-gray-500" />
              </div>
              <PasswordInput
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 bg-[#0a0a0a] border border-white/10 rounded-lg pl-9 text-[14px] text-white focus:outline-none focus:border-indigo-500 transition-colors placeholder-gray-500"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 flex items-center justify-center space-x-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white text-[14px] font-medium rounded-lg transition-all shadow-lg shadow-indigo-500/20"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>
                {selectedDemoRole ? `Sign In as ${selectedDemoRole.label}` : 'Sign In'}
              </span>
            )}
          </button>
        </form>

        {/* Quick Demo Staff Roles */}
        <div className="mt-5 pt-4 border-t border-white/10">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-[12px] font-semibold uppercase tracking-wider text-gray-400">
              Quick Demo Roles (Click to fill)
            </span>
            <span className="text-[12px] text-gray-500">CMS Staff Roles</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ROLE_PERMISSION_LIST.map((spec) => {
              const isSelected = selectedDemoRole?.role === spec.role;
              return (
                <button
                  key={spec.role}
                  type="button"
                  onClick={() => handleSelectDemoRole(spec)}
                  className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition ${isSelected
                      ? 'bg-yellow-500/15 border-yellow-500/60 text-yellow-300 shadow-sm'
                      : 'bg-[#0a0a0a] border-white/10 text-gray-300 hover:border-white/25 hover:text-white'
                    }`}
                >
                  {spec.label}
                </button>
              );
            })}
          </div>

          {selectedDemoRole && (
            <div className="mt-3 p-3 rounded-lg bg-[#0a0a0a] border border-white/10 text-[12px] space-y-1">
              <div className="flex items-center gap-1.5 text-yellow-400 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>
                  {selectedDemoRole.label} — {selectedDemoRole.scopeSummary}
                </span>
              </div>
              <p className="text-gray-400">
                Credentials filled:{' '}
                <span className="text-gray-200 font-mono">{selectedDemoRole.demoIdentifier}</span> /{' '}
                <span className="text-gray-200 font-mono">{selectedDemoRole.demoSecret}</span>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
