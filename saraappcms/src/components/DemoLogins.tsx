import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { DEMO_LOGINS } from '../config/demoLogins';
import { ROLE_PERMISSION_LIST, type CmsRole } from '../config/rolePermissions';

/** Buttons on the login page that fill in a test login. Only for a developer's PC, see Login.tsx. */
export default function DemoLogins({ onPick }: { onPick: (login: { identifier: string; secret: string; label: string }) => void }) {
  const [role, setRole] = useState<CmsRole | null>(null);
  const roles = ROLE_PERMISSION_LIST.flatMap((spec) => (spec.role === 'VIEWER' ? [] : [{ ...spec, ...DEMO_LOGINS[spec.role] }]));
  const selected = roles.find((r) => r.role === role);

  return (
    <div className="mt-5 pt-4 border-t border-fg/10">
      <div className="flex items-center justify-between mb-2.5">
        <span className="text-[12px] font-semibold uppercase tracking-wider text-ink-400">Quick Demo Roles (Click to fill)</span>
        <span className="text-[12px] text-ink-500">CMS Staff Roles</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {roles.map((r) => (
          <button
            key={r.role}
            type="button"
            onClick={() => {
              setRole(r.role);
              onPick({ identifier: r.identifier, secret: r.secret, label: r.label });
            }}
            className={`px-2.5 py-1.5 rounded-lg border text-[12px] font-medium transition ${
              r.role === role
                ? 'bg-gold-500/15 border-gold-500/60 text-gold-300 shadow-sm'
                : 'bg-canvas border-fg/10 text-ink-300 hover:border-fg/25 hover:text-heading'
            }`}
          >
            {r.label}
          </button>
        ))}
      </div>

      {selected && (
        <div className="mt-3 p-3 rounded-lg bg-canvas border border-fg/10 text-[12px] space-y-1">
          <div className="flex items-center gap-1.5 text-gold-400 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>
              {selected.label} — {selected.scopeSummary}
            </span>
          </div>
          <p className="text-ink-400">
            Credentials filled: <span className="text-ink-200 font-mono">{selected.identifier}</span> /{' '}
            <span className="text-ink-200 font-mono">{selected.secret}</span>
          </p>
        </div>
      )}
    </div>
  );
}
