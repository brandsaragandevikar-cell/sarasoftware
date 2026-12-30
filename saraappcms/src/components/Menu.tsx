import type { LucideIcon } from 'lucide-react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useMenuStore } from '../store/menuStore';

/** One line of the menu at the left. In the small menu only the icon shows; the mouse and screen readers still get the name. */
export function MenuLink({ to, icon: Icon, label, gold = false }: { to: string; icon: LucideIcon; label: string; gold?: boolean }) {
  const small = useMenuStore((s) => s.small);
  return (
    <NavLink
      to={to}
      title={small ? label : undefined}
      className={({ isActive }) =>
        `flex items-center space-x-3 px-3.5 py-2.5 rounded-lg transition-colors ${isActive
          ? 'bg-info-500/10 text-info-400'
          : 'text-ink-400 hover:text-heading hover:bg-fg/5'
        }`
      }
    >
      <Icon className={`w-5 h-5 shrink-0 ${gold ? 'text-gold-400' : ''}`} />
      {/* Without width instead of hidden: the line keeps its height, so the icons stay where they are */}
      <span className={`font-medium whitespace-nowrap ${gold ? 'text-gold-400' : ''} ${small ? 'w-0 overflow-hidden' : ''}`}>{label}</span>
    </NavLink>
  );
}

/** Makes the menu as narrow as its icons, or wide again. */
export function MenuToggle() {
  const { small, toggle } = useMenuStore();
  const label = small ? 'Make menu wide' : 'Make menu small';
  const Icon = small ? PanelLeftOpen : PanelLeftClose;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      aria-controls="menu"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-fg/5 hover:text-heading"
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}
