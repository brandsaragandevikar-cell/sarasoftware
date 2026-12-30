import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type PaginationState,
  type Row,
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
import { askConfirm, askText } from '../../store/askStore';
import { useAuthStore } from '../../store/authStore';
import { ColumnFilter } from './ColumnFilter';
import { ExportMenus } from './ExportMenus';
import { DATE_PRESETS, dayOf } from './dateRanges';
import { compareValues, describeFilter, findRows, isActive, isEmpty, isNumeric, searchTextOf, sumOf, textOf } from './filters.ts';
import { LongRows } from './LongRows';
import { PageJump } from './PageJump';
import { PAGE_SIZES } from './pages.ts';
import { Popover } from './Popover';
import type { CellValue, Column, Filter, Filters } from './types.ts';
import { useColumnWidths } from './useColumnWidths';

export type { Column } from './types.ts';

/** What the table sends to the server for a long list (Bills, Customers). Same search, sort and filters as here. */
export interface ServerQuery {
  search: string;
  /** "column:asc" or "column:desc" */
  sort?: string;
  /** Filters as the server reads them; date presets are already turned into from/to */
  filters: Record<string, unknown>;
}

/** A long list that the server searches, sorts and pages. Plan: docs/06-data-table/data-table-plan.md */
export interface ServerSource<T> {
  /** One page of rows in the order asked, and how many rows the search and filters find in all */
  page: (query: ServerQuery & { limit: number; offset: number }, signal: AbortSignal) => Promise<{ rows: T[]; total: number }>;
  /** How many rows the search and filters find, and what the columns with totals add up to */
  totals: (query: ServerQuery, signal: AbortSignal) => Promise<{ count: number; sums: Record<string, number> }>;
  /** Every row the search and filters find, for download and print. Refused when there are too many. */
  all: (query: ServerQuery, signal: AbortSignal) => Promise<T[]>;
  /** Every value of a choice column, with how many rows have it. Not narrowed by the search. */
  choices: (column: string, signal: AbortSignal) => Promise<Array<{ value: string; count: number }>>;
}

/** Largest number of rows a download or print takes from the server in one go */
export const SERVER_EXPORT_LIMIT = 50_000;

/** Turns the table's filters into what the server reads: the date presets become days */
function serverFilters(filters: Filters): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const today = dayOf(Date.now());
  for (const [id, f] of Object.entries(filters)) {
    if (!isActive(f)) continue;
    if (f.kind === 'date' && 'preset' in f) {
      const range = DATE_PRESETS.find((p) => p.id === f.preset)?.range(today);
      if (range) out[id] = { kind: 'date', from: range.from, to: range.to };
    } else {
      out[id] = f;
    }
  }
  return out;
}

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
  /** For a long list: the server searches, sorts, filters and pages it. `data` is then not used. */
  server?: ServerSource<T>;
  /** Change this number to load the server list again (after a bill or customer changed) */
  refreshKey?: number;
  /** Makes the Excel of Download itself, from the chosen rows (Products: every detail, ready to upload again) */
  excelDownload?: (rows: T[]) => Promise<void>;
}

const MANY = 10;
/** A page with more rows than this draws only the rows near the visible part */
const LONG_PAGE = 100;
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
  server,
  refreshKey = 0,
  excelDownload,
}: DataTableProps<T>) {
  const serverOn = Boolean(server);
  const userId = useAuthStore((s) => s.user?.id);
  const viewKey = `sara-table:${userId ?? ''}:${name}`;
  const [view, setView] = useState(() => readView(viewKey));
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [showFilters, setShowFilters] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZES[0] });
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const sizing = useColumnWidths();
  const headerRow = useRef<HTMLTableRowElement>(null);
  const scrollBox = useRef<HTMLDivElement>(null);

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
  const localFound = useMemo(() => findRows(data, columns, calmSearch, filters, searchText), [data, columns, calmSearch, filters, searchText]);

  // ---- Server mode: the server finds, sorts and pages the rows
  const serverQuery = useMemo<ServerQuery>(
    () => ({ search: search.trim(), sort: sorting[0] ? `${sorting[0].id}:${sorting[0].desc ? 'desc' : 'asc'}` : undefined, filters: serverFilters(filters) }),
    [search, sorting, filters],
  );
  const [askedQuery, setAskedQuery] = useState(serverQuery);
  // Typing waits a moment, so that one request is sent for a word, not one for each letter
  useEffect(() => {
    const timer = setTimeout(() => setAskedQuery(serverQuery), 300);
    return () => clearTimeout(timer);
  }, [serverQuery]);
  const serverRef = useRef(server);
  serverRef.current = server;
  const [serverPage, setServerPage] = useState<{ rows: T[]; total: number } | null>(null);
  const [serverSums, setServerSums] = useState<{ count: number; sums: Record<string, number> } | null>(null);
  const [serverBusy, setServerBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverChoices, setServerChoices] = useState<Record<string, Array<{ value: string; count: number }>>>({});
  useEffect(() => {
    const source = serverRef.current;
    if (!source) return;
    const current = new AbortController();
    setServerBusy(true);
    source
      .page({ ...askedQuery, limit: pagination.pageSize, offset: pagination.pageIndex * pagination.pageSize }, current.signal)
      .then((result) => {
        setServerPage(result);
        setServerError(null);
      })
      .catch((err: unknown) => {
        if (!current.signal.aborted) setServerError(err instanceof Error ? err.message : 'Could not load the list');
      })
      .finally(() => {
        if (!current.signal.aborted) setServerBusy(false);
      });
    return () => current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the source is read through serverRef
  }, [askedQuery, pagination.pageIndex, pagination.pageSize, refreshKey]);
  useEffect(() => {
    const source = serverRef.current;
    if (!source) return;
    const current = new AbortController();
    source
      .totals(askedQuery, current.signal)
      .then((result) => setServerSums(result))
      .catch(() => undefined);
    return () => current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the source is read through serverRef
  }, [askedQuery, refreshKey]);
  // The values to tick in each choice filter: all of them, not only those on this page
  useEffect(() => {
    const source = serverRef.current;
    if (!source) return;
    const current = new AbortController();
    const choiceColumns = columns.filter((c) => c.type === 'choice');
    Promise.all(
      choiceColumns.map((c) =>
        source
          .choices(c.id, current.signal)
          .then((list) => [c.id, list] as const)
          .catch(() => null),
      ),
    ).then((results) => {
      if (current.signal.aborted) return;
      const next: Record<string, Array<{ value: string; count: number }>> = {};
      for (const r of results) if (r) next[r[0]] = r[1];
      setServerChoices(next);
    });
    return () => current.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the source is read through serverRef
  }, [refreshKey]);

  const all: T[] = serverOn ? (serverPage?.rows ?? []) : data;
  const found = serverOn ? all : localFound;
  const foundCount = serverOn ? (serverPage?.total ?? 0) : found.length;
  const serverPageCount = Math.max(1, Math.ceil(foundCount / pagination.pageSize));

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
    manualPagination: serverOn,
    manualSorting: serverOn,
    manualFiltering: serverOn,
    pageCount: serverOn ? serverPageCount : undefined,
    getRowId,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: setPagination,
    autoResetPageIndex: false,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const pageCount = serverOn ? serverPageCount : Math.max(1, table.getPageCount());
  // After deleting rows or a shorter list the old page may not exist any more
  if (pagination.pageIndex >= pageCount) setPagination((p) => ({ ...p, pageIndex: pageCount - 1 }));
  const pageRows = table.getRowModel().rows;
  const sortedRows = table.getSortedRowModel().rows;
  const longPage = pageRows.length > LONG_PAGE;
  useLayoutEffect(() => {
    if (longPage) sizing.hold(headerRow.current!);
    else sizing.release();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sizing is new on every render
  }, [longPage, sizing.widths]);
  // Another page starts at its first row
  useEffect(() => {
    if (scrollBox.current) scrollBox.current.scrollTop = 0;
  }, [pagination]);
  // Only rows that are found: a ticked row that a filter hides is never deleted or downloaded
  const selected = sortedRows.filter((r) => rowSelection[r.id]);
  const from = foundCount === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const active = columns.flatMap((c) => {
    const filter = filters[c.id];
    return isActive(filter) ? [{ column: c, filter }] : [];
  });
  const limited = active.length > 0 || search.trim() !== '';
  const totals = shown.filter((c) => c.total);
  const incomplete = Boolean(progress && progress.loaded < progress.total);
  const noRecords = serverOn ? !limited && foundCount === 0 && !serverBusy : data.length === 0;

  const exportable = (list: Column<T>[]) => list.filter((c) => c.exportable !== false);
  const askDelete = async () => {
    const ids = selected.map((r) => r.id);
    const n = ids.length;
    const heading = `Delete ${count(n)} ${n === 1 ? 'item' : 'items'}?`;
    // Many at once, perhaps from other pages: a quick click on Delete is not enough
    if (n > MANY) {
      const typed = await askText({
        title: heading,
        text: `You are about to delete ${count(n)} items from "${title}". This cannot be undone.`,
        label: `Type ${n} to delete them.`,
        mustEqual: String(n),
        yes: 'Delete',
        danger: true,
      });
      if (typed === null) return;
    } else if (!(await askConfirm({ title: heading, text: `Are you sure you want to delete ${n} item(s)? This cannot be undone.`, yes: 'Delete', danger: true }))) return;
    onDeleteSelected!(ids);
    setRowSelection({});
  };

  const pinned = 'sticky z-10 bg-inherit';
  const SELECT_WIDTH = 44;
  const tableWidth = sizing.widths ? shown.reduce((s, c) => s + sizing.widthOf(c.id)!, SELECT_WIDTH + (actions ? (sizing.widthOf('actions') ?? 160) : 0)) : undefined;

  const drawRow = (row: Row<T>) => (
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
  );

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
                  excel: excelDownload,
                  disabled: incomplete || (serverOn ? foundCount === 0 : data.length === 0),
                  rows: {
                    selected: selected.map((r) => r.original),
                    found: serverOn ? [] : sortedRows.map((r) => r.original),
                    page: pageRows.map((r) => r.original),
                    all: serverOn ? [] : data,
                  },
                  counts: serverOn ? { found: foundCount, all: 0 } : undefined,
                  loadFound: serverOn
                    ? async () => {
                        const controller = new AbortController();
                        if (foundCount > SERVER_EXPORT_LIMIT) throw new Error(`${count(foundCount)} rows is too many to download here. Narrow the search or filters to ${count(SERVER_EXPORT_LIMIT)} rows or less.`);
                        return server!.all(askedQuery, controller.signal);
                      }
                    : undefined,
                  columns: { visible: exportable(shown), all: exportable(ordered) },
                  filters: [...(search.trim() ? [`Search: "${search.trim()}"`] : []), ...active.map(({ column, filter }) => `${column.header}: ${describeFilter(column.type, filter)}`)],
                }}
              />
            )}
          </div>
        </div>

        {serverError && (
          <p role="alert" className="text-sm text-danger-400">The list could not be loaded: {serverError}</p>
        )}
        {serverOn && serverBusy && (
          <p role="status" className="flex items-center gap-2 text-xs text-ink-400">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
          </p>
        )}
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
            {!serverOn && selected.length < found.length && (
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
              <button type="button" onClick={() => void askDelete()} className="flex items-center gap-2 px-3 py-1.5 bg-danger-600/20 text-danger-500 hover:bg-danger-600/30 border border-danger-500/20 rounded-lg font-medium">
                <Trash2 className="w-4 h-4" /> Delete ({count(selected.length)})
              </button>
            )}
          </div>
        )}
      </div>

      <div ref={scrollBox} className="overflow-auto max-h-[75vh]">
        <table
          aria-label={title}
          className={`text-left border-separate border-spacing-0 ${tableWidth ? 'table-fixed' : 'w-full'}`}
          style={{ width: tableWidth }}
        >
          <thead className="sticky top-0 z-20 bg-surface-2">
            <tr ref={headerRow} className="bg-surface-2">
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
                        <ColumnFilter column={c} rows={all} choices={serverOn ? serverChoices[c.id] : undefined} filter={filters[c.id]} onChange={(f) => setFilter(c.id, f)} />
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
          {longPage ? (
            <LongRows rows={pageRows} columnCount={shown.length + (actions ? 2 : 1)} scrollBox={scrollBox} drawRow={drawRow} />
          ) : (
            <tbody>{pageRows.map(drawRow)}</tbody>
          )}
        </table>
        {pageRows.length === 0 && (
          <div className="px-6 py-16 text-center text-ink-500">
            {noRecords ? 'No records yet.' : 'Nothing found.'}{' '}
            {limited && <button type="button" onClick={clearAll} className="text-info-400 underline">Clear search and filters</button>}
          </div>
        )}
      </div>

      <div className="border-t border-fg/5 bg-surface-2 px-6 py-4 space-y-3">
        {totals.length > 0 && foundCount > 0 && (
          <p className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-400" aria-label="Totals">
            <span>Total of {count(serverOn ? (serverSums?.count ?? 0) : found.length)} {limited ? 'found' : 'rows'}:</span>
            {totals.map((c) => <span key={c.id}>{c.header} <b className="text-heading">{textOf(c.type, serverOn ? (serverSums?.sums[c.id] ?? 0) : sumOf(found, c))}</b></span>)}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-sm text-ink-400">
            <span role="status">
              {count(from)}-{count(from === 0 ? 0 : from + pageRows.length - 1)} of {count(foundCount)}{limited && (serverOn ? ' found' : ` found (${count(data.length)} in total)`)}
            </span>
            <select
              aria-label="Rows on a page"
              value={pagination.pageSize}
              onChange={(e) => setPagination({ pageIndex: 0, pageSize: Number(e.target.value) })}
              className="bg-canvas border border-fg/10 text-ink-300 text-sm rounded-lg p-1.5 outline-none focus:ring-1 focus:ring-info-500"
            >
              {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n.toLocaleString('en-IN')}</option>)}
            </select>
          </div>
          <nav aria-label="Pages" className="inline-flex -space-x-px">
            <button type="button" aria-label="First page" onClick={() => table.firstPage()} disabled={!table.getCanPreviousPage()} className={`${pageButton} rounded-l-md`}><ChevronsLeft className="h-4 w-4" /></button>
            <button type="button" aria-label="Previous page" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className={pageButton}><ChevronLeft className="h-4 w-4" /></button>
            <span className="px-4 py-2 border border-fg/10 bg-surface text-sm text-ink-300">
              <PageJump page={pagination.pageIndex + 1} pageCount={pageCount} onGo={(page) => setPagination((p) => ({ ...p, pageIndex: page - 1 }))} />
            </span>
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
