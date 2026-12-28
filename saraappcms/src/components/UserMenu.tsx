import { LogOut, Settings, UserRound } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';
import { Popover } from './DataTable/Popover';

const item = 'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left font-medium transition-colors';

/** The signed-in person at the top right. A click opens Profile, Settings and Sign Out. */
export function UserMenu() {
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clearAuth);
  const navigate = useNavigate();
  const initials = (user?.name || 'User')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  return (
    <Popover
      label="My account"
      className="flex items-center gap-4 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-info-500"
      panelClassName="w-56 !p-2"
      button={
        <>
          {user && (
            <span className="text-right hidden sm:block">
              <span className="block text-sm font-semibold text-heading">{user.name}</span>
              <span className="block text-[11px] text-ink-400 font-mono">{user.employee_code || user.mobile || user.email}</span>
            </span>
          )}
          <span className="w-10 h-10 rounded-full bg-info-500/20 border border-info-500/30 flex items-center justify-center text-info-400 font-bold hover:bg-info-500/30 transition-colors">
            {initials || 'U'}
          </span>
        </>
      }
    >
      {(close) => {
        const open = (path: string) => () => {
          close();
          navigate(path);
        };
        return (
          <>
            <button type="button" onClick={open('/profile')} className={`${item} text-ink-300 hover:bg-fg/5 hover:text-heading`}>
              <UserRound className="w-4 h-4" /> Profile
            </button>
            <button type="button" onClick={open('/settings')} className={`${item} text-ink-300 hover:bg-fg/5 hover:text-heading`}>
              <Settings className="w-4 h-4" /> Settings
            </button>
            <div className="my-1 border-t border-fg/10" />
            <button type="button" onClick={clearAuth} className={`${item} text-ink-300 hover:bg-danger-500/10 hover:text-danger-400`}>
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </>
        );
      }}
    </Popover>
  );
}
