import { Link } from 'react-router-dom';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { useAuthStore } from '../store/authStore';
import { formatIndianPhone } from '../utils/phone';

/** The signed-in person's own details. They are only shown here; an Admin changes them in Users & Staff. */
export default function Profile() {
  const user = useAuthStore((s) => s.user);
  const perms = getRolePermissionSpec(user?.role || 'VIEWER');
  const branches = user?.assignedBranches ?? [];
  const details: Array<[string, string]> = [
    ['Name', user?.name || '-'],
    ['Mobile', formatIndianPhone(user?.mobile)],
    ['Email', user?.email || '-'],
    ['Role', perms.label],
    ['Employee code', user?.employee_code || '-'],
  ];

  return (
    <div className="pb-8 max-w-3xl">
      <h2 className="text-[20px] font-semibold text-heading mb-2">Profile</h2>
      <p className="text-ink-400 mb-8">
        {perms.canManageUsers ? (
          <>You can change these details in <Link to="/users" className="text-info-400 underline">Users &amp; Staff</Link>.</>
        ) : (
          'To change these details, please ask an Admin.'
        )}
      </p>
      <dl className="bg-surface border border-fg/5 rounded-2xl shadow-lg divide-y divide-fg/5">
        {details.map(([label, value]) => (
          <div key={label} className="grid sm:grid-cols-3 gap-1 px-6 py-4">
            <dt className="text-ink-400">{label}</dt>
            <dd className="sm:col-span-2 font-medium text-heading break-words">{value}</dd>
          </div>
        ))}
        <div className="grid sm:grid-cols-3 gap-1 px-6 py-4">
          <dt className="text-ink-400">Branches</dt>
          <dd className="sm:col-span-2 font-medium text-heading">
            {branches.length === 0 ? '-' : (
              <ul className="space-y-1">
                {branches.map((b) => (
                  <li key={b.assignmentId || b.branchId}>
                    {b.name} ({b.code}){b.isPrimary && branches.length > 1 && <span className="text-ink-400 font-normal"> · Main branch</span>}
                  </li>
                ))}
              </ul>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}
