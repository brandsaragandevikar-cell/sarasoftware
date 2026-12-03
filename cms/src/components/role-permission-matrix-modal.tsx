import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import {
  ROLE_MATRIX_COLUMNS,
  ROLE_VISIBILITY_ROWS,
  type RoleMatrixRoleId,
} from '../config/role-visibility-matrix';

interface RolePermissionMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Displays the menu visibility matrix and role hierarchy matching the CMS role view.
 */
export function RolePermissionMatrixModal({
  isOpen,
  onClose,
}: RolePermissionMatrixModalProps) {
  const [selectedRowId, setSelectedRowId] = useState<string>('dashboard-role-view');
  const [selectedRoleId, setSelectedRoleId] = useState<RoleMatrixRoleId>('ADMIN');

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm font-sans"
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-matrix-modal-title"
      onClick={onClose}
    >
      <div
        className="bg-[#141414] border border-white/10 rounded-2xl w-full max-w-[96vw] xl:max-w-[1340px] max-h-[92vh] overflow-hidden shadow-2xl flex flex-col"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4 px-6 py-4 border-b border-white/5 bg-[#1a1a1a]">
          <div>
            <h2
              id="role-matrix-modal-title"
              className="text-[20px] font-semibold text-white tracking-tight"
            >
              Dashboard &amp; Role View
            </h2>
            <p className="text-sm text-gray-400 mt-0.5">
              Menu visibility for each role, within its assigned scope.
            </p>
          </div>

          <div className="flex items-center gap-5">
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-2 text-gray-300">
                <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-emerald-400">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
                <span>Visible in scope</span>
              </span>
              <span className="inline-flex items-center gap-2 text-gray-400">
                <span className="text-gray-500 font-medium" aria-hidden="true">
                  —
                </span>
                <span>Hidden</span>
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close role and permission matrix"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto bg-[#0a0a0a]">
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_270px] gap-5 items-start">
            {/* Role & Permission Table */}
            <div className="bg-[#141414] border border-white/10 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#1a1a1a] border-b border-white/10">
                      <th
                        scope="col"
                        className="px-4 py-3 text-xs font-semibold text-gray-300 whitespace-nowrap min-w-[175px]"
                      >
                        Sidebar menu
                      </th>
                      {ROLE_MATRIX_COLUMNS.map((col) => {
                        const isColumnSelected = selectedRoleId === col.id;
                        return (
                          <th
                            key={col.id}
                            scope="col"
                            className={`px-2 py-3 text-center align-top min-w-[80px] transition-colors ${
                              isColumnSelected ? 'bg-white/[0.03]' : ''
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedRoleId(col.id)}
                              className="inline-flex flex-col items-center gap-1.5 w-full rounded-lg py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500"
                            >
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold leading-none border ${
                                  col.isPrimary
                                    ? 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
                                    : isColumnSelected
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : 'bg-white/5 text-gray-400 border-white/10'
                                }`}
                              >
                                {col.code}
                              </span>
                              <span
                                className={`text-xs font-medium leading-tight text-center ${
                                  isColumnSelected ? 'text-white' : 'text-gray-300'
                                }`}
                              >
                                {col.label}
                              </span>
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/5 text-sm">
                    {ROLE_VISIBILITY_ROWS.map((row) => {
                      const isRowSelected = selectedRowId === row.id;
                      return (
                        <tr
                          key={row.id}
                          onClick={() => setSelectedRowId(row.id)}
                          className={`cursor-pointer transition-colors ${
                            isRowSelected
                              ? 'bg-yellow-500/[0.07]'
                              : 'hover:bg-white/[0.03]'
                          }`}
                        >
                          <th
                            scope="row"
                            className={`px-4 py-2.5 text-[13px] whitespace-nowrap border-l-2 ${
                              isRowSelected
                                ? 'border-l-yellow-400 text-yellow-300 font-semibold'
                                : 'border-l-transparent text-gray-200 font-medium'
                            }`}
                          >
                            {row.label}
                          </th>

                          {ROLE_MATRIX_COLUMNS.map((col) => {
                            const isVisible = row.visibility[col.id];
                            const isColumnSelected = selectedRoleId === col.id;
                            return (
                              <td
                                key={col.id}
                                className={`px-2 py-2.5 text-center ${
                                  isColumnSelected && !isRowSelected ? 'bg-white/[0.02]' : ''
                                }`}
                              >
                                {isVisible ? (
                                  <span
                                    className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-500/15 border border-emerald-500/25 text-emerald-400"
                                    title={`${col.label}: Visible in scope`}
                                  >
                                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span className="sr-only">Visible in scope</span>
                                  </span>
                                ) : (
                                  <span
                                    className="inline-flex items-center justify-center text-gray-500 text-sm select-none"
                                    title={`${col.label}: Hidden`}
                                  >
                                    <span aria-hidden="true">—</span>
                                    <span className="sr-only">Hidden</span>
                                  </span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Role Hierarchy Card */}
            <aside className="bg-[#141414] border border-white/10 rounded-2xl p-5 flex flex-col justify-between">
              <div>
                <h3 className="text-base font-semibold text-white">Role hierarchy</h3>
                <p className="text-xs text-gray-400 mt-0.5">Read from top to bottom</p>

                <div className="relative mt-4">
                  <div
                    aria-hidden="true"
                    className="absolute left-[19px] top-4 bottom-4 w-px bg-white/10"
                  />
                  <ol className="relative space-y-1.5">
                    {ROLE_MATRIX_COLUMNS.map((col) => {
                      const isSelected = selectedRoleId === col.id;
                      return (
                        <li key={col.id} className="relative z-10">
                          <button
                            type="button"
                            onClick={() => setSelectedRoleId(col.id)}
                            className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl border text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500 ${
                              isSelected
                                ? 'bg-white/[0.05] border-white/10 text-white'
                                : 'border-transparent hover:bg-white/[0.03] text-gray-300'
                            }`}
                          >
                            <span
                              className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[11px] font-semibold leading-none border shrink-0 ${
                                col.isPrimary
                                  ? 'bg-yellow-500/15 text-yellow-300 border-yellow-500/30'
                                  : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
                              }`}
                            >
                              {col.code}
                            </span>
                            <span
                              className={`text-sm font-medium ${
                                isSelected ? 'text-white' : 'text-gray-200'
                              }`}
                            >
                              {col.label}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-white/5 space-y-1">
                <p className="text-xs font-semibold text-white">Admin has the broadest access.</p>
                <p className="text-xs text-gray-400">
                  Other roles use their assigned menu scope.
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}
