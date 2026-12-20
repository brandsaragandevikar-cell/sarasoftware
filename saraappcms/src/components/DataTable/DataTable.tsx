import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronsUpDown,
  ChevronUp,
  ListFilter,
  Loader2,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import { ColumnFilter } from './ColumnFilter';
import { ExportMenus } from './ExportMenus';
import { compareValues, describeFilter, findRows, isActive, isEmpty, isNumeric, searchTextOf, sumOf, textOf } from './filters.ts';
import { Popover } from './Popover';
import type { CellValue, Column, Filter, Filters } from './types.ts';
import { useColumnWidths } from './useColumnWidths';

export type { Column } from './types.ts';

interface DataTableProps<T extends object> {
  /** Short name in small letters: used for the file name and to remember the columns */
  name: string;
  title: string;
  data: T[];
  /** Keep this in useMemo: a new list makes the table search all rows again */
  columns: Column<T>[];
  getRowId?: (row: T) => string;
  /** Buttons at the end of each row */
  actions?: (row: T) => ReactNode;
  onDeleteSelected?: (ids: string[]) => void;
  onBulkEditSelected?: (ids: string[]) => void;
  toolbarActions?: ReactNode;
  /** Set while a long list is still loading: what is found and added up is not complete yet */
  progress?: { loaded: number; total: number } | null;
  /** False: this user may look, but not download, copy or print */
  canExport?: boolean;
}

const MANY = 10;
const PAGE_SIZES = [10, 25, 50, 100, 500];
const toolButton = 'flex items-center gap-2 px-3 py-2 bg-surface-3 text-heading border border-fg/10 rounded-lg text-sm font-medium transition hover:bg-fg/10';
const pageButton = 'px-2 py-2 border border-fg/10 bg-surface-3 text-ink-400 hover:bg-fg/10 disabled:opacity-40 transition';
const count = (n: number) => n.toLocaleString('en-IN');

interface View {
  /** Only the columns the user switched on or off */
  visible: Record<string, boolean>;
  order: string[];
}
const NORMAL_VIEW: View = { visible: {}, order: [] };

function readView(key: string): View {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (saved && typeof saved.visible === 'object' && Array.isArray(saved.order)) return saved;
  } catch {
    // a broken or blocked storage only means the normal view
  }
  return NORMAL_VIEW;
}

/** The table of all CMS lists. Plan and rules: docs/06-data-table/data-table-plan.md */
export function DataTable<T extends object>({
  name,
  title,
  data,
  columns,
  getRowId = (row) => String((row as { id?: unknown }).id),
  actions,
  onDeleteSelected,
  onBulkEditSelected,
  toolbarActions,
  progress,
  canExport = true,
}: DataTableProps<T>) {
  const userId = useAuthStore((s) => s.user?.id);
  const viewKey = `sara-table:${userId ?? ''}:${name}`;
  const [view, setView] = useState(() => readView(viewKey));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const sizing = useColumnWidths();

  const firstPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));
  const changeView = (next: View) => {
    setView(next);
    try {
      localStorage.setItem(viewKey, JSON.stringify(next));
    } catch {
      // not remembered, the table still works
    }
  };
  const setFilter = (id: string, filter: Filter | undefined) => {
    setFilters((f) => ({ ...f, [id]: filter }));
    if (filter?.kind === 'top') setSorting([{ id, desc: filter.direction === 'highest' }]);
    firstPage();
  };
  const clearAll = () => {
    setSearch('');
    setFilters({});
    firstPage();
  };

  // ---- Which rows
  const searchText = useMemo(() => {
    const known = new WeakMap<T, string>();
    return (row: T) => {
      const text = known.get(row) ?? searchTextOf(row, columns);
      known.set(row, text);
      return text;
    };
  }, [columns]);
  const calmSearch = useDeferredValue(search);
  const found = useMemo(() => findRows(data, columns, calmSearch, filters, searchText), [data, columns, calmSearch, filters, searchText]);

  // ---- Which columns, in which order
  const ordered = useMemo(() => {
    const place = (id: string) => (view.order.includes(id) ? view.order.indexOf(id) : Infinity);
    return columns.map((c, i) => ({ c, i })).sort((a, b) => place(a.c.id) - place(b.c.id) || a.i - b.i).map(({ c }) => c);
  }, [columns, view.order]);
  const isVisible = (c: Column<T>) => view.visible[c.id] ?? !c.hidden;
  const shown = ordered.filter(isVisible);

  const definitions = useMemo<ColumnDef<T>[]>(
    () =>
      columns.map((c) => ({
        id: c.id,
        // Empty values become undefined, because those can be kept at the end in both directions
        accessorFn: (row) => {
          const value = c.value(row);
          return isEmpty(value) ? undefined : value;
        },
        sortingFn: (a, b) => compareValues(c.type, a.getValue(c.id) as CellValue, b.getValue(c.id) as CellValue),
        sortUndefined: 'last',
        sortDescFirst: false,
      })),
    [columns],
  );
  const table = useReactTable({
    data: found,
    columns: definitions,
    state: { sorting, rowSelection, pagination },
    getRowId,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const pageCount = Math.max(1, table.getPageCount());
  // After deleting rows or a shorter list the old page may not exist any more
  if (pagination.pageIndex >= pageCount) setPagination((p) => ({ ...p, pageIndex: pageCount - 1 }));
  const pageRows = table.getRowModel().rows;
  const sortedRows = table.getSortedRowModel().rows;
  // Only rows that are found: a ticked row that a filter hides is never deleted or downloaded
  const selected = sortedRows.filter((r) => rowSelection[r.id]);
  const from = found.length === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const active = columns.flatMap((c) => {
    const filter = filters[c.id];
    return isActive(filter) ? [{ column: c, filter }] : [];
  });
  const limited = active.length > 0 || search.trim() !== '';
  const totals = shown.filter((c) => c.total);
  const incomplete = Boolean(progress && progress.loaded < progress.total);

  const exportable = (list: Column<T>[]) => list.filter((c) => c.exportable !== false);
  const askDelete = () => {
    const n = selected.length;
    // Many at once, perhaps from other pages: a quick click on OK is not enough
    if (n > MANY) {
      const typed = window.prompt(`You are about to delete ${count(n)} items from "${title}". This cannot be undone.\n\nType ${n} to delete them.`);
      if (typed === null) return;
      if (typed.trim() !== String(n)) return window.alert('The number is not the same. Nothing was deleted.');
    } else if (!window.confirm(`Are you sure you want to delete ${n} item(s)? This cannot be undone.`)) return;
    onDeleteSelected!(selected.map((r) => r.id));
    setRowSelection({});
  };

  const pinned = 'sticky z-10 bg-inherit';
  const SELECT_WIDTH = 44;
  const tableWidth = sizing.widths ? shown.reduce((s, c) => s + sizing.widthOf(c.id)!, SELECT_WIDTH + (actions ? (sizing.widthOf('actions') ?? 160) : 0)) : undefined;

  return (
    <div className="w-full bg-surface border border-fg/5 rounded-2xl overflow-hidden flex flex-col shadow-2xl">
      <div className="p-4 border-b border-fg/5 bg-surface-2 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                firstPage();
              }}
              aria-label={`Search in ${title}`}
              placeholder="Search the whole table..."
              className="block w-full pl-10 pr-3 py-2 border border-fg/10 rounded-lg bg-canvas text-ink-300 placeholder-ink-500 focus:outline-none focus:ring-1 focus:ring-info-500 focus:border-info-500 text-sm"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {toolbarActions}
            <button type="button" aria-pressed={showFilters} onClick={() => setShowFilters(!showFilters)} className={`${toolButton} ${showFilters ? 'border-info-500' : ''}`}>
              <ListFilter className="w-4 h-4" /> Filters{active.length > 0 && ` (${active.length})`}
            </button>
            <Popover label="Columns" button={<><Settings2 className="w-4 h-4" /> Columns</>} className={toolButton} panelClassName="w-72">
              {() => <ColumnList columns={ordered} isVisible={isVisible} view={view} onChange={changeView} onReset={() => { changeView(NORMAL_VIEW); sizing.reset(); }} />}
            </Popover>
            {canExport && (
              <ExportMenus
                source={{
                  name,
                  title,
                  disabled: incomplete || data.length === 0,
                  rows: { selected: selected.map((r) => r.original), found: sortedRows.map((r) => r.original), page: pageRows.map((r) => r.original), all: data },
                  columns: { visible: exportable(shown), all: exportable(ordered) },
                  filters: [...(search.trim() ? [`Search: "${search.trim()}"`] : []), ...active.map(({ column, filter }) => `${column.header}: ${describeFilter(column.type, filter)}`)],
                }}
              />
            )}
          </div>
        </div>

        {incomplete && (
          <p role="status" className="flex items-center gap-2 text-sm text-warning-400">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading {count(progress!.loaded)} of {count(progress!.total)}. Search and totals are not complete yet.
          </p>
        )}
        {active.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {active.map(({ column, filter }) => (
              <span key={column.id} className="inline-flex items-center gap-1.5 rounded-full border border-info-500/30 bg-info-500/10 py-1 pl-3 pr-1.5 text-info-400">
                {column.header}: {describeFilter(column.type, filter)}
                <button type="button" aria-label={`Remove filter ${column.header}`} onClick={() => setFilter(column.id, undefined)} className="rounded-full p-0.5 hover:bg-info-500/20"><X className="w-3 h-3" /></button>
              </span>
            ))}
            <button type="button" onClick={clearAll} className="text-ink-400 underline hover:text-heading">Clear all</button>
          </div>
        )}
        {selected.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-ink-300">
            <span>{count(selected.length)} selected</span>
            {selected.length < found.length && (
              <button type="button" onClick={() => setRowSelection(Object.fromEntries(sortedRows.map((r) => [r.id, true])))} className="text-info-400 underline">
                Select all {count(found.length)} found
              </button>
            )}
            <button type="button" onClick={() => setRowSelection({})} className="text-ink-400 underline">Clear selection</button>
            {onBulkEditSelected && (
              <button
                type="button"
                onClick={() => {
                  onBulkEditSelected(selected.map((r) => r.id));
                  setRowSelection({});
                }}
                className="flex items-center gap-2 px-3 py-1.5 bg-info-600/20 text-info-400 hover:bg-info-600/30 border border-info-500/20 rounded-lg font-medium"
              >
                <Settings2 className="w-4 h-4" /> Edit ({count(selected.length)})
              </button>
            )}
            {onDeleteSelected && (
              <button type="button" onClick={askDelete} className="flex items-center gap-2 px-3 py-1.5 bg-danger-600/20 text-danger-500 hover:bg-danger-600/30 border border-danger-500/20 rounded-lg font-medium">
                <Trash2 className="w-4 h-4" /> Delete ({count(selected.length)})
              </button>
            )}
          </div>
        )}
      </div>

      <div className="overflow-auto max-h-[75vh]">
        <table
          aria-label={title}
          className={`text-left border-separate border-spacing-0 ${tableWidth ? 'table-fixed' : 'w-full'}`}
          style={{ width: tableWidth }}
        >
          <thead className="sticky top-0 z-20 bg-surface-2">
            <tr className="bg-surface-2">
              <th className={`${pinned} px-3 py-3 border-b border-fg/5`} style={{ left: 0, width: SELECT_WIDTH, minWidth: SELECT_WIDTH }}>
                <input
                  type="checkbox"
                  aria-label="Select this page"
                  checked={pageRows.length > 0 && table.getIsAllPageRowsSelected()}
                  ref={(box) => {
                    if (box) box.indeterminate = table.getIsSomePageRowsSelected();
                  }}
                  onChange={table.getToggleAllPageRowsSelectedHandler()}
                />
              </th>
              {shown.map((c, i) => {
                const column = table.getColumn(c.id)!;
                const sorted = column.getIsSorted();
                return (
                  <th
                    key={c.id}
                    data-column={c.id}
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    className={`relative px-4 py-3 border-b border-fg/5 text-xs font-semibold text-ink-400 uppercase tracking-wider align-top ${i === 0 ? pinned : ''}`}
                    style={{ left: i === 0 ? SELECT_WIDTH : undefined, width: sizing.widthOf(c.id) }}
                  >
                    <button type="button" onClick={column.getToggleSortingHandler()} className="flex max-w-full items-center gap-1 uppercase hover:text-heading" title="Sort">
                      <span className="truncate">{c.header}</span>
                      {sorted === 'asc' ? <ArrowUp className="w-3.5 h-3.5 shrink-0 text-info-400" /> : sorted === 'desc' ? <ArrowDown className="w-3.5 h-3.5 shrink-0 text-info-400" /> : <ChevronsUpDown className="w-3.5 h-3.5 shrink-0 opacity-40" />}
                    </button>
                    {showFilters && (
                      <div className="mt-2">
                        <ColumnFilter column={c} rows={data} filter={filters[c.id]} onChange={(f) => setFilter(c.id, f)} />
                      </div>
                    )}
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      aria-label={`Width of ${c.header}`}
                      tabIndex={0}
                      title="Drag to change the width, double click for the normal width"
                      className="absolute right-0 top-0 h-full w-2 cursor-col-resize touch-none select-none border-r border-fg/10 hover:border-info-500 focus:border-info-500 outline-none"
                      {...sizing.handle(c.id)}
                    />
                  </th>
                );
              })}
              {actions && (
                <th data-column="actions" className="px-4 py-3 border-b border-fg/5 text-xs font-semibold text-ink-400 uppercase tracking-wider align-top" style={{ width: sizing.widths ? (sizing.widthOf('actions') ?? 160) : undefined }}>
                  Actions
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row) => (
              <tr key={row.id} className={row.getIsSelected() ? 'bg-surface-3' : 'bg-surface hover:bg-surface-2'}>
                <td className={`${pinned} px-3 py-3 border-b border-fg/5`} style={{ left: 0 }}>
                  <input type="checkbox" aria-label="Select row" checked={row.getIsSelected()} onChange={row.getToggleSelectedHandler()} />
                </td>
                {shown.map((c, i) => (
                  <td
                    key={c.id}
                    className={`px-4 py-3 border-b border-fg/5 text-sm text-ink-300 ${i === 0 ? pinned : ''} ${isNumeric(c.type) && !c.cell ? 'tabular-nums' : ''} ${sizing.widths ? 'overflow-hidden break-words' : ''}`}
                    style={{ left: i === 0 ? SELECT_WIDTH : undefined }}
                  >
                    {c.cell ? c.cell(row.original) : textOf(c.type, c.value(row.original)) || <span className="text-ink-500">-</span>}
                  </td>
                ))}
                {actions && <td className="px-4 py-3 border-b border-fg/5">{actions(row.original)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
        {pageRows.length === 0 && (
          <div className="px-6 py-16 text-center text-ink-500">
            {data.length === 0 ? 'No records yet.' : 'Nothing found.'}{' '}
            {data.length > 0 && limited && <button type="button" onClick={clearAll} className="text-info-400 underline">Clear search and filters</button>}
          </div>
        )}
      </div>

      <div className="border-t border-fg/5 bg-surface-2 px-6 py-4 space-y-3">
        {totals.length > 0 && found.length > 0 && (
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-400" aria-label="Totals">
            <span>Total of {count(found.length)} {limited ? 'found' : 'rows'}:</span>
            {totals.map((c) => <span key={c.id}>{c.header} <b className="text-heading">{textOf(c.type, sumOf(found, c))}</b></span>)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-sm text-ink-400">
            <span role="status">
              {count(from)}-{count(from === 0 ? 0 : from + pageRows.length - 1)} of {count(found.length)}{limited && ` found (${count(data.length)} in total)`}
            </span>
            <select
              aria-label="Rows on a page"
              value={pagination.pageSize}
              onChange={(e) => setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })}
              className="bg-canvas border border-fg/10 text-ink-300 text-sm rounded-lg p-1.5 outline-none focus:ring-1 focus:ring-info-500"
            >
              {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n}</option>)}
            </select>
          </div>
          <nav aria-label="Pages" className="inline-flex -space-x-px">
            <button type="button" aria-label="First page" onClick={() => table.firstPage()} disabled={!table.getCanPreviousPage()} className={`${pageButton} rounded-l-md`}><ChevronsLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Previous page" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className={pageButton}><ChevronLeft className="h-4 w-4" /></button>
            <span className="px-4 py-2 border border-fg/10 bg-surface text-sm text-ink-300">Page {count(pagination.pageIndex + 1)} of {count(pageCount)}</span>
            <button type="button" aria-label="Next page" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} className={pageButton}><ChevronRight className="h-4 w-4" /></button>
            <button type="button" aria-label="Last page" onClick={() => table.lastPage()} disabled={!table.getCanNextPage()} className={`${pageButton} rounded-r-md`}><ChevronsRight className="h-4 w-4" /></button>
          </nav>
        </div>
      </div>
    </div>
  );
}

/** Switch columns on and off and move them. */
function ColumnList<T>({ columns, isVisible, view, onChange, onReset }: { columns: Column<T>[]; isVisible: (c: Column<T>) => boolean; view: View; onChange: (view: View) => void; onReset: () => void }) {
  const visible = columns.filter(isVisible).length;
  const move = (index: number, by: -1 | 1) => {
    const order = columns.map((c) => c.id);
    [order[index], order[index + by]] = [order[index + by], order[index]];
    onChange({ ...view, order });
  };
  return (
    <div className="space-y-2">
      {columns.map((c, i) => (
        <div key={c.id} className="flex items-center gap-2">
          <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 py-0.5">
            <input
              type="checkbox"
              checked={isVisible(c)}
              disabled={isVisible(c) && visible === 1}
              onChange={(e) => onChange({ ...view, visible: { ...view.visible, [c.id]: e.target.checked } })}
            />
            <span className="truncate">{c.header}</span>
          </label>
          <button type="button" aria-label={`Move ${c.header} left`} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 hover:bg-fg/10 disabled:opacity-30"><ChevronUp className="w-3.5 h-3.5" /></button>
          <button type="button" aria-label={`Move ${c.header} right`} disabled={i === columns.length - 1} onClick={() => move(i, 1)} className="rounded p-1 hover:bg-fg/10 disabled:opacity-30"><ChevronDown className="w-3.5 h-3.5" /></button>
        </div>
      ))}
      <div className="flex gap-2 border-t border-fg/10 pt-2 text-xs">
        <button type="button" onClick={() => onChange({ ...view, visible: Object.fromEntries(columns.map((c) => [c.id, true])) })} className="rounded-lg border border-fg/10 px-3 py-1.5 hover:bg-fg/5">Show all</button>
        <button type="button" onClick={onReset} className="rounded-lg border border-fg/10 px-3 py-1.5 hover:bg-fg/5">Reset</button>
      </div>
    </div>
  );
}
