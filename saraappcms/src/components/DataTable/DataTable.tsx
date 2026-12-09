import { useState } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  flexRender,
} from '@tanstack/react-table';
import type {
  ColumnDef,
  SortingState,
  VisibilityState,
  RowSelectionState,
} from '@tanstack/react-table';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Search,
  Settings2,
  Trash2,
  Download,
} from 'lucide-react';
import * as XLSX from 'xlsx';

interface DataTableProps<TData extends object> {
  data: TData[];
  columns: ColumnDef<TData, any>[];
  onDeleteSelected?: (selectedIds: string[]) => void;
  onBulkEditSelected?: (selectedIds: string[]) => void;
  getRowId?: (row: TData) => string;
  tableName?: string;
  meta?: any;
  toolbarActions?: React.ReactNode;
}

export function DataTable<TData extends object>({
  data,
  columns,
  onDeleteSelected,
  onBulkEditSelected,
  getRowId,
  tableName = 'Data',
  meta,
  toolbarActions,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState('');
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [isColumnDropdownOpen, setIsColumnDropdownOpen] = useState(false);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, globalFilter, columnVisibility, rowSelection },
    meta,
    enableRowSelection: true,
    getRowId: getRowId || ((row: any, index: number) => row.id ? String(row.id) : String(index)),
    onRowSelectionChange: setRowSelection,
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    globalFilterFn: 'includesString',
  });

  const selectedRows = table.getFilteredSelectedRowModel().rows;

  const handleExport = () => {
    const rowsToExport = selectedRows.length > 0
      ? selectedRows
      : table.getCoreRowModel().rows;

    const exportData = rowsToExport.map(row => {
      const formatted: Record<string, unknown> = {};
      
      // Include original imported columns if they exist
      const originalRow = row.original as any;
      if (originalRow && originalRow.metadata) {
        Object.assign(formatted, originalRow.metadata);
      }

      row.getVisibleCells().forEach(cell => {
        if (cell.column.id !== 'select' && cell.column.id !== 'actions') {
          formatted[cell.column.id] = cell.getValue();
        }
      });
      return formatted;
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, tableName);

    const now = new Date();
    const pad = (n: number) => n.toString().padStart(2, '0');
    const dateStr = `${pad(now.getDate())}${pad(now.getMonth() + 1)}${now.getFullYear()}_${pad(now.getHours())}:${pad(now.getMinutes())}`;

    XLSX.writeFile(wb, `${tableName.toLowerCase()}_export_${dateStr}.xlsx`);
  };

  const handleBulkDelete = () => {
    if (!onDeleteSelected) return;
    const ids = selectedRows.map(row => row.id);
    if (window.confirm(`Are you sure you want to delete ${ids.length} item(s)?`)) {
      onDeleteSelected(ids);
      setRowSelection({});
    }
  };

  const { pageIndex, pageSize } = table.getState().pagination;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const from = filteredCount === 0 ? 0 : pageIndex * pageSize + 1;
  const to = Math.min((pageIndex + 1) * pageSize, filteredCount);

  return (
    <div className="w-full bg-surface border border-fg/5 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
      {/* Toolbar */}
      <div className="p-4 border-b border-fg/5 bg-surface-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="relative w-full sm:w-72">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-4 w-4 text-ink-400" />
          </div>
          <input
            type="text"
            value={globalFilter}
            onChange={e => setGlobalFilter(e.target.value)}
            className="block w-full pl-10 pr-3 py-2 border border-fg/10 rounded-lg bg-canvas text-ink-300 placeholder-ink-500 focus:outline-none focus:ring-1 focus:ring-info-500 focus:border-info-500 text-sm transition-colors"
            placeholder="Search all columns..."
          />
        </div>

        <div className="flex items-center space-x-2">
          {selectedRows.length > 0 && onDeleteSelected && (
            <button
              onClick={handleBulkDelete}
              className="flex items-center space-x-2 px-3 py-2 bg-danger-600/20 text-danger-500 hover:bg-danger-600/30 border border-danger-500/20 rounded-lg text-sm font-medium transition-colors"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete ({selectedRows.length})</span>
            </button>
          )}

          {selectedRows.length > 0 && onBulkEditSelected && (
            <button
              onClick={() => {
                onBulkEditSelected(selectedRows.map(row => row.id));
                setRowSelection({});
              }}
              className="flex items-center space-x-2 px-3 py-2 bg-info-600/20 text-info-400 hover:bg-info-600/30 border border-info-500/20 rounded-lg text-sm font-medium transition-colors"
            >
              <Settings2 className="w-4 h-4" />
              <span>Edit ({selectedRows.length})</span>
            </button>
          )}

          {toolbarActions}

          <button
            onClick={handleExport}
            className="flex items-center space-x-2 px-3 py-2 bg-surface-3 text-heading hover:bg-surface-3 border border-fg/10 rounded-lg text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setIsColumnDropdownOpen(v => !v)}
              className="flex items-center space-x-2 px-3 py-2 bg-surface-3 text-heading hover:bg-surface-3 border border-fg/10 rounded-lg text-sm font-medium transition-colors"
            >
              <Settings2 className="w-4 h-4" />
              <span>Columns</span>
            </button>
            {isColumnDropdownOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setIsColumnDropdownOpen(false)} />
                <div className="absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-surface-2 ring-1 ring-scrim/10 z-20 border border-fg/10 py-1">
                  {table.getAllLeafColumns().map(column => {
                    if (column.id === 'select' || column.id === 'actions') return null;
                    return (
                      <label key={column.id} className="flex items-center px-4 py-2 text-sm text-ink-300 hover:bg-fg/5 cursor-pointer">
                        <input
                          type="checkbox"
                          className="mr-3 h-4 w-4 rounded border-ink-600 text-info-600 focus:ring-info-500 bg-canvas"
                          checked={column.getIsVisible()}
                          onChange={column.getToggleVisibilityHandler()}
                        />
                        {String(column.columnDef.header ?? column.id)}
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-surface-2 border-b border-fg/5">
            {table.getHeaderGroups().map(headerGroup => (
              <tr key={headerGroup.id}>
                {headerGroup.headers.map(header => (
                  <th
                    key={header.id}
                    className="px-6 py-4 text-xs font-semibold text-ink-400 uppercase tracking-wider whitespace-nowrap"
                  >
                    {!header.isPlaceholder && (
                      <div
                        className={`flex items-center space-x-1 ${header.column.getCanSort() ? 'cursor-pointer select-none hover:text-heading transition-colors' : ''}`}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        <span>{flexRender(header.column.columnDef.header, header.getContext())}</span>
                        {header.column.getIsSorted() === 'asc' && <ChevronDown className="w-3.5 h-3.5 rotate-180 text-info-400" />}
                        {header.column.getIsSorted() === 'desc' && <ChevronDown className="w-3.5 h-3.5 text-info-400" />}
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-fg/5">
            {table.getRowModel().rows.length > 0 ? (
              table.getRowModel().rows.map(row => (
                <tr
                  key={row.id}
                  className={`hover:bg-fg/[0.02] transition-colors ${row.getIsSelected() ? 'bg-info-500/[0.03]' : ''}`}
                >
                  {row.getVisibleCells().map(cell => (
                    <td key={cell.id} className="px-6 py-4">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={columns.length} className="px-6 py-16 text-center text-ink-500">
                  No records found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      <div className="border-t border-fg/5 bg-surface-2 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <span className="text-sm text-ink-400">
            Showing <span className="text-heading font-medium">{from}</span>–<span className="text-heading font-medium">{to}</span> of <span className="text-heading font-medium">{filteredCount}</span>
          </span>
          <select
            value={pageSize}
            onChange={e => table.setPageSize(Number(e.target.value))}
            className="bg-canvas border border-fg/10 text-ink-300 text-sm rounded-lg p-1.5 outline-none focus:ring-1 focus:ring-info-500"
          >
            {[10, 50, 100, 500].map(n => (
              <option key={n} value={n}>Show {n}</option>
            ))}
          </select>
        </div>

        <nav className="inline-flex rounded-md shadow-sm -space-x-px">
          <button onClick={() => table.setPageIndex(0)} disabled={!table.getCanPreviousPage()} className="px-2 py-2 rounded-l-md border border-fg/10 bg-surface-3 text-ink-400 hover:bg-surface-3 disabled:opacity-40 transition-colors">
            <ChevronsLeft className="h-4 w-4" />
          </button>
          <button onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className="px-2 py-2 border border-fg/10 bg-surface-3 text-ink-400 hover:bg-surface-3 disabled:opacity-40 transition-colors">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="px-4 py-2 border border-fg/10 bg-surface text-sm text-ink-300">
            Page {pageIndex + 1} of {table.getPageCount() || 1}
          </span>
          <button onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} className="px-2 py-2 border border-fg/10 bg-surface-3 text-ink-400 hover:bg-surface-3 disabled:opacity-40 transition-colors">
            <ChevronRight className="h-4 w-4" />
          </button>
          <button onClick={() => table.setPageIndex(table.getPageCount() - 1)} disabled={!table.getCanNextPage()} className="px-2 py-2 rounded-r-md border border-fg/10 bg-surface-3 text-ink-400 hover:bg-surface-3 disabled:opacity-40 transition-colors">
            <ChevronsRight className="h-4 w-4" />
          </button>
        </nav>
      </div>
    </div>
  );
}
