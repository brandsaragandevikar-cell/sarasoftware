import { lazy, Suspense, useState } from 'react';
import { useAuthStore } from '../store/authStore';
import { normalizeIndianPhone } from '../utils/phone';
import { Lock, Mail, Loader2, AlertCircle } from 'lucide-react';
import { API_BASE } from '../utils/api';
import { PasswordInput } from '../components/PasswordInput';

// Always on a developer's PC. In the live build only while VITE_DEMO_LOGINS is "on"; otherwise the logins are not in its files
const DemoLogins = import.meta.env.DEV || import.meta.env.VITE_DEMO_LOGINS === 'on' ? lazy(() => import('../components/DemoLogins')) : null;

export default function Login() {
  const setAuth = useAuthStore((state) => state.setAuth);

  const [demoLabel, setDemoLabel] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <div data-theme="dark" className="min-h-screen bg-canvas text-body flex items-center justify-center p-4 relative overflow-hidden">
      <div className="w-full max-w-md bg-surface border border-fg/10 rounded-2xl p-6 sm:p-8 relative z-10 shadow-2xl">
        <div className="flex justify-center mb-4">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-gold-400 to-gold-600 flex items-center justify-center shadow-lg">
            <span className="text-on-accent font-bold text-[20px]">S</span>
          </div>
        </div>

        <div className="text-center mb-6">
          <h2 className="text-[20px] font-semibold text-heading mb-1 tracking-tight">
            SARA <span className="font-normal text-ink-400">CMS</span>
          </h2>
          <p className="text-ink-400 text-[14px]">
            Sign in to manage your showroom and test role permissions.
          </p>
        </div>

        {error && (
          <div className="bg-danger-500/10 border border-danger-500/20 px-3.5 py-2.5 rounded-lg mb-4 flex items-start space-x-2.5 text-danger-400">
            <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <p className="text-[14px]">{error}</p>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="block text-[14px] font-medium text-ink-300 mb-1.5">
              Mobile Number or Email
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Mail className="h-4 w-4 text-ink-500" />
              </div>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                className="w-full h-10 bg-canvas border border-fg/10 rounded-lg pl-9 text-[14px] text-heading focus:outline-none focus:border-info-500 transition-colors placeholder-ink-500"
                placeholder="+91 98980 45120 or name@sara.com"
              />
            </div>
          </div>

          <div>
            <label className="block text-[14px] font-medium text-ink-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Lock className="h-4 w-4 text-ink-500" />
              </div>
              <PasswordInput
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full h-10 bg-canvas border border-fg/10 rounded-lg pl-9 text-[14px] text-heading focus:outline-none focus:border-info-500 transition-colors placeholder-ink-500"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-10 flex items-center justify-center space-x-2 bg-info-600 hover:bg-info-700 disabled:opacity-50 disabled:hover:bg-info-600 text-on-color text-[14px] font-medium rounded-lg transition-all shadow-lg shadow-info-500/20"
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>
                {demoLabel ? `Sign In as ${demoLabel}` : 'Sign In'}
              </span>
            )}
          </button>
        </form>

        {DemoLogins && (
          <Suspense fallback={null}>
            <DemoLogins
              onPick={(login) => {
                setDemoLabel(login.label);
                setIdentifier(login.identifier);
                setPassword(login.secret);
                setError(null);
              }}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
