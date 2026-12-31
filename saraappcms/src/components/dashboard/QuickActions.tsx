import { PackagePlus, ShoppingBag, UserPlus, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { canOpenCustomers, getRolePermissionSpec, NEW_BILL_ROLES } from '../../config/rolePermissions';
import type { CmsUser } from '../../store/authStore';
import { Card } from './Card';

/** Only what this person may do; nothing at all when there is nothing. */
export function QuickActions({ user }: { user: CmsUser | null }) {
  const actions = [
    { to: '/invoices?new=1', label: 'New Sale', icon: ShoppingBag, may: NEW_BILL_ROLES.includes(user?.role ?? '') },
    { to: '/customers?new=1', label: 'Add Customer', icon: UserPlus, may: canOpenCustomers(user) },
    { to: '/products/bulk', label: 'Add Product', icon: PackagePlus, may: getRolePermissionSpec(user?.role).canViewCatalog },
  ].filter((a) => a.may);
  if (actions.length === 0) return null;
  return (
    <Card icon={Zap} title="Quick Actions">
      <div className="grid grid-cols-[repeat(auto-fit,minmax(72px,1fr))] gap-2.5">
        {actions.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex flex-col items-center gap-2 rounded-xl border border-gold-500/20 bg-gold-500/8 px-1 py-4 text-center text-xs font-semibold text-ink-200 transition hover:bg-gold-500/15"
          >
            <Icon className="h-6 w-6 text-gold-400" />
            {label}
          </Link>
        ))}
      </div>
    </Card>
  );
}
