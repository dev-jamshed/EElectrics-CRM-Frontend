import type {
  ColumnFiltersState,
  ColumnDef,
  ExpandedState,
  FilterFn,
  RowSelectionState,
  SortingState
} from "@tanstack/react-table";
import {
  flexRender,
  getCoreRowModel,
  getExpandedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable
} from "@tanstack/react-table";
import type { DateRange } from "react-day-picker";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckSquare, ChevronDown, ChevronRight, ChevronUp, Download, FileSpreadsheet, FileText, Printer, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateRangePicker } from "@/components/date-range-picker";
import { Select } from "@/components/ui/select";

declare module "@tanstack/react-table" {
  interface FilterFns {
    dateRange: FilterFn<unknown>;
  }
}

type TableFilter = {
  id: string;
  label: string;
  options: { label: string; value: string }[];
};

type BulkSelectionContext<T> = {
  selectedRows: T[];
  selectedIds: string[];
  clearSelection: () => void;
};

type DataTableProps<T> = {
  data: T[];
  columns: ColumnDef<T>[];
  searchPlaceholder?: string;
  filters?: TableFilter[];
  dateFilter?: { id?: string; label?: string; getValue?: (row: T) => string | Date | null | undefined };
  getMobileTitle?: (row: T) => ReactNode;
  getMobileDescription?: (row: T) => ReactNode;
  getMobileMeta?: (row: T) => ReactNode;
  getMobileHref?: (row: T) => string;
  getMobileActions?: (row: T) => ReactNode;
  getRowId?: (row: T, index: number) => string;
  enableSelection?: boolean;
  renderBulkActions?: (context: BulkSelectionContext<T>) => ReactNode;
  renderExpandedRow?: (row: T) => ReactNode;
  emptyText?: string;
  desktopAt?: "md" | "lg";
  tableMinWidth?: string;
  compactDesktop?: boolean;
  naturalPageScroll?: boolean;
};

export function DataTable<T>({
  data,
  columns,
  searchPlaceholder = "Search...",
  filters = [],
  dateFilter,
  getMobileTitle,
  getMobileDescription,
  getMobileMeta,
  getMobileHref,
  getMobileActions,
  getRowId,
  enableSelection = false,
  renderBulkActions,
  renderExpandedRow,
  emptyText = "No records found.",
  desktopAt = "md",
  tableMinWidth = "920px",
  compactDesktop = false,
  naturalPageScroll = false
}: DataTableProps<T>) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const [expanded, setExpanded] = useState<ExpandedState>({});
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [manualDateRange, setManualDateRange] = useState<DateRange | undefined>();
  const memoColumns = useMemo(() => columns, [columns]);
  const tableData = useMemo(() => {
    if (!dateFilter?.getValue || (!manualDateRange?.from && !manualDateRange?.to)) return data;
    return data.filter((row) => dateInRange(dateFilter.getValue?.(row), manualDateRange));
  }, [data, dateFilter, manualDateRange]);

  const resolvedGetRowId = useMemo(
    () => (row: T, index: number) => {
      if (getRowId) return getRowId(row, index);
      const recordId = (row as { id?: unknown })?.id;
      return recordId !== undefined && recordId !== null ? String(recordId) : String(index);
    },
    [getRowId]
  );

  useEffect(() => {
    if (!enableSelection) return;
    const validIds = new Set(tableData.map((row, index) => resolvedGetRowId(row, index)));
    setRowSelection((current) => {
      const entries = Object.entries(current).filter(([id, checked]) => checked && validIds.has(id));
      if (entries.length === Object.keys(current).length) return current;
      return Object.fromEntries(entries);
    });
  }, [enableSelection, resolvedGetRowId, tableData]);

  const table = useReactTable({
    data: tableData,
    columns: memoColumns,
    state: { globalFilter, sorting, columnFilters, expanded, rowSelection },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onExpandedChange: setExpanded,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: enableSelection,
    getRowId: resolvedGetRowId,
    getRowCanExpand: () => Boolean(renderExpandedRow),
    getCoreRowModel: getCoreRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: { pageSize: 10 }
    },
    filterFns: {
      dateRange: ((row, columnId, filterValue) => {
        const range = filterValue as DateRange | undefined;
        if (!range?.from && !range?.to) return true;
        const raw = row.getValue(columnId);
        if (!raw) return false;
        const time = new Date(String(raw)).getTime();
        if (Number.isNaN(time)) return false;
        const from = range.from ? startOfDay(range.from).getTime() : Number.NEGATIVE_INFINITY;
        const to = range.to ? endOfDay(range.to).getTime() : Number.POSITIVE_INFINITY;
        return time >= from && time <= to;
      }) as FilterFn<T>
    }
  });

  const setDateRange = (value: DateRange | undefined) => {
    setManualDateRange(value);
    if (dateFilter?.id && !dateFilter.getValue) table.getColumn(dateFilter.id)?.setFilterValue(value);
    table.setPageIndex(0);
  };

  const dateRange = dateFilter?.getValue
    ? manualDateRange
    : dateFilter?.id
      ? (table.getColumn(dateFilter.id)?.getFilterValue() as DateRange | undefined)
      : manualDateRange;
  const hasFilters = Boolean(globalFilter || columnFilters.length || manualDateRange?.from || manualDateRange?.to);
  const selectedRowsList = table.getSelectedRowModel().rows;
  const selectedRows = selectedRowsList.map((row) => row.original);
  const selectedIds = selectedRowsList.map((row) => row.id);
  const filteredRows = table.getFilteredRowModel().rows;
  const clearSelection = () => setRowSelection({});
  const extraColumnCount = (enableSelection ? 1 : 0) + (renderExpandedRow ? 1 : 0);
  const allFilteredSelected =
    enableSelection &&
    filteredRows.length > 0 &&
    filteredRows.every((row) => Boolean(rowSelection[row.id]));
  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      clearSelection();
      return;
    }
    setRowSelection(Object.fromEntries(filteredRows.map((row) => [row.id, true])));
  };
  const desktopTableClass =
    desktopAt === "lg"
      ? "hidden overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm lg:block"
      : "hidden overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm md:block";
  const mobileRowsClass = desktopAt === "lg" ? "space-y-3 lg:hidden" : "space-y-3 md:hidden";

  const exportRows = () => {
    const exportable = (columnId: string, header: unknown) => {
      const label = typeof header === "string" ? header.trim().toLowerCase() : "";
      return columnId !== "actions" && label !== "action" && label !== "actions";
    };
    const headers = table
      .getHeaderGroups()[0]
      .headers
      .filter((header) => exportable(header.column.id, header.column.columnDef.header))
      .map((header) => String(header.column.columnDef.header ?? ""));
    const rows = table.getFilteredRowModel().rows.map((row) =>
      row.getVisibleCells().filter((cell) => exportable(cell.column.id, cell.column.columnDef.header)).map((cell) => String(cell.getValue() ?? ""))
    );
    return { headers, rows };
  };

  const download = (filename: string, content: string, type: string) => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const { headers, rows } = exportRows();
    const csv = [headers, ...rows]
      .map((row) => row.map((value) => `"${value.replace(/"/g, '""')}"`).join(","))
      .join("\n");
    download("records.csv", csv, "text/csv;charset=utf-8");
  };

  const exportExcel = () => {
    const { headers, rows } = exportRows();
    const html = tableHtml(headers, rows);
    download("records.xls", html, "application/vnd.ms-excel;charset=utf-8");
  };

  const printTable = (title: string) => {
    const { headers, rows } = exportRows();
    const popup = window.open("", "_blank", "width=1100,height=800");
    if (!popup) return;
    popup.document.write(`<!doctype html><html><head><title>${title}</title><style>
      body { font-family: Arial, sans-serif; color: #111827; margin: 24px; }
      h1 { font-size: 20px; margin-bottom: 16px; }
      table { width: 100%; border-collapse: collapse; font-size: 12px; }
      th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; }
      th { background: #f3f4f6; }
    </style></head><body><h1>${title}</h1>${tableHtml(headers, rows)}</body></html>`);
    popup.document.close();
    popup.focus();
    popup.print();
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border/50 bg-card/70 p-3 shadow-sm backdrop-blur-xl">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <label className="relative min-w-0 flex-1 xl:max-w-[360px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
            value={globalFilter}
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder={searchPlaceholder}
              className="h-11 w-full rounded-xl border border-border/70 bg-background px-3 pl-10 text-base outline-none transition placeholder:text-muted-foreground focus:ring-2 focus:ring-ring/30 sm:h-10 sm:text-sm"
          />
        </label>
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-end">
            {dateFilter ? <DateRangePicker value={dateRange} onChange={setDateRange} placeholder={dateFilter.label ?? "Date range"} /> : null}
            {filters.map((filter) => (
              <label key={filter.id} className="relative min-w-0 lg:w-[170px]">
                <span className="sr-only">{filter.label}</span>
                <Select
                  value={String(table.getColumn(filter.id)?.getFilterValue() ?? "ALL")}
                  onChange={(event) => table.getColumn(filter.id)?.setFilterValue(event.target.value === "ALL" ? undefined : event.target.value)}
                  className="h-10 rounded-xl border-border/70 bg-background text-sm shadow-sm"
                >
                  <option value="ALL">{filter.label}</option>
                  {filter.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </label>
            ))}
            {hasFilters ? (
              <Button
                type="button"
                variant="ghost"
                className="h-10 rounded-xl px-3 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setGlobalFilter("");
                  setColumnFilters([]);
                  setManualDateRange(undefined);
                }}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="grid w-full grid-cols-4 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:gap-2">
            <Button type="button" variant="outline" size="sm" onClick={exportCsv} className="h-9 rounded-xl border-border/70 bg-background px-2 text-xs shadow-sm sm:px-3">
              <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> <span className="truncate">CSV</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={exportExcel} className="h-9 rounded-xl border-border/70 bg-background px-2 text-xs shadow-sm sm:px-3">
              <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> <span className="truncate">Excel</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => printTable("Records PDF")} className="h-9 rounded-xl border-border/70 bg-background px-2 text-xs shadow-sm sm:px-3">
              <FileText className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> <span className="truncate">PDF</span>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => printTable("Records")} className="h-9 rounded-xl border-border/70 bg-background px-2 text-xs shadow-sm sm:px-3">
              <Printer className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" /> <span className="truncate">Print</span>
            </Button>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {table.getFilteredRowModel().rows.length} shown
          </span>
        </div>
      </div>

      {enableSelection && selectedIds.length > 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/[0.06] px-3.5 py-3 shadow-sm backdrop-blur-xl animate-in fade-in slide-in-from-top-1 duration-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground shadow-sm">
              <CheckSquare className="h-3.5 w-3.5" />
              {selectedIds.length} selected
            </span>
            {filteredRows.length > selectedIds.length ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 rounded-xl px-2.5 text-xs font-semibold text-primary hover:bg-primary/10"
                onClick={toggleSelectAllFiltered}
              >
                Select all {filteredRows.length}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 rounded-xl px-2.5 text-xs font-medium text-muted-foreground hover:bg-background/70 hover:text-foreground"
              onClick={clearSelection}
            >
              <X className="mr-1 h-3.5 w-3.5" />
              Clear
            </Button>
          </div>
          {renderBulkActions ? (
            <div className="flex flex-wrap items-center gap-2">
              {renderBulkActions({ selectedRows, selectedIds, clearSelection })}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className={desktopTableClass}>
        <div className={naturalPageScroll ? "overflow-x-hidden" : "overflow-x-auto"}>
        <table className={naturalPageScroll ? "w-full table-auto text-left text-sm" : "w-full text-left text-sm"} style={naturalPageScroll ? undefined : { minWidth: tableMinWidth }}>
          <thead className="bg-secondary/50 text-xs font-semibold uppercase text-muted-foreground">
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id}>
                {enableSelection ? (
                  <th className={compactDesktop ? "w-9 px-2 py-3 text-center" : "w-11 px-3 py-3 text-center"}>
                    <div className="flex items-center justify-center">
                      <Checkbox
                        aria-label="Select all visible rows"
                        checked={
                          table.getIsAllPageRowsSelected()
                            ? true
                            : table.getIsSomePageRowsSelected()
                              ? "indeterminate"
                              : false
                        }
                        onCheckedChange={(checked) => table.toggleAllPageRowsSelected(Boolean(checked))}
                      />
                    </div>
                  </th>
                ) : null}
                {renderExpandedRow ? <th className={compactDesktop ? "w-8 px-1.5 py-3" : "w-11 px-2 py-3"}><span className="sr-only">Details</span></th> : null}
                {headerGroup.headers.map((header) => (
                  <th key={header.id} className={compactDesktop ? "px-2.5 py-3 text-left font-semibold" : "px-4 py-3 text-left font-semibold"}>
                    {header.isPlaceholder ? null : (
                      <button className="inline-flex items-center gap-1.5 font-semibold" onClick={header.column.getToggleSortingHandler()}>
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {{
                          asc: <ChevronUp className="h-3.5 w-3.5" />,
                          desc: <ChevronDown className="h-3.5 w-3.5" />
                        }[header.column.getIsSorted() as string] ?? null}
                      </button>
                    )}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody className="divide-y divide-border/50">
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <Fragment key={row.id}>
                  <tr
                    className={renderExpandedRow
                      ? row.getIsExpanded()
                        ? "cursor-pointer bg-primary/[0.055] shadow-[inset_3px_0_0_hsl(var(--primary))] transition-all duration-300 ease-smooth hover:bg-primary/[0.075]"
                        : row.getIsSelected()
                          ? "cursor-pointer bg-primary/[0.04] transition-all duration-300 ease-smooth hover:bg-primary/[0.06]"
                          : "cursor-pointer transition-all duration-300 ease-smooth hover:bg-secondary/40"
                      : row.getIsSelected()
                        ? "bg-primary/[0.04] transition-all duration-300 ease-smooth hover:bg-primary/[0.06]"
                        : "transition-all duration-300 ease-smooth hover:bg-secondary/40"}
                    onClick={(event) => {
                      if (!renderExpandedRow || (event.target as HTMLElement).closest("a, button, input, select, textarea, [role='checkbox']")) return;
                      row.toggleExpanded();
                    }}
                  >
                    {enableSelection ? (
                      <td className={compactDesktop ? "w-9 px-2 py-4 align-middle" : "w-11 px-3 py-5 align-middle"} onClick={(event) => event.stopPropagation()}>
                        <div className="flex items-center justify-center">
                          <Checkbox
                            aria-label="Select row"
                            checked={row.getIsSelected()}
                            onCheckedChange={(checked) => row.toggleSelected(Boolean(checked))}
                          />
                        </div>
                      </td>
                    ) : null}
                    {renderExpandedRow ? (
                      <td className={compactDesktop ? "w-8 px-1.5 py-4 align-middle" : "w-11 px-2 py-5 align-middle"}>
                        <button
                          type="button"
                          className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground"
                          aria-label={row.getIsExpanded() ? "Collapse details" : "Expand details"}
                          aria-expanded={row.getIsExpanded()}
                          onClick={(event) => {
                            event.stopPropagation();
                            row.toggleExpanded();
                          }}
                        >
                          <ChevronRight className={row.getIsExpanded() ? "h-4 w-4 rotate-90 transition-transform duration-300 ease-emphasized" : "h-4 w-4 transition-transform duration-300 ease-emphasized"} />
                        </button>
                      </td>
                    ) : null}
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={compactDesktop ? "px-2.5 py-5 align-middle" : "px-4 py-5 align-middle"}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                  {renderExpandedRow ? (
                    <tr className={row.getIsExpanded() ? "bg-primary/[0.025]" : "h-0 bg-transparent"} aria-hidden={!row.getIsExpanded()}>
                      <td colSpan={columns.length + extraColumnCount} className={row.getIsExpanded() ? "border-x border-b border-t border-primary/35 p-0 shadow-[inset_3px_0_0_hsl(var(--primary))]" : "border-0 p-0"}>
                        <div className="smooth-collapse" data-open={row.getIsExpanded()}>
                          <div className="overflow-hidden">
                            {renderExpandedRow(row.original)}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              ))
            ) : (
              <tr>
                <td className="px-4 py-12 text-center text-muted-foreground" colSpan={columns.length + extraColumnCount}>
                  {emptyText}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>

      <div className={mobileRowsClass}>
        {enableSelection && table.getRowModel().rows.length > 0 ? (
          <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-card/80 px-3.5 py-2.5 shadow-sm">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-foreground">
              <Checkbox
                aria-label="Select all visible rows"
                checked={
                  table.getIsAllPageRowsSelected()
                    ? true
                    : table.getIsSomePageRowsSelected()
                      ? "indeterminate"
                      : false
                }
                onCheckedChange={(checked) => table.toggleAllPageRowsSelected(Boolean(checked))}
              />
              <span>Select all on page ({table.getRowModel().rows.length})</span>
            </label>
            {selectedIds.length > 0 ? (
              <span className="text-xs font-semibold text-primary">{selectedIds.length} selected</span>
            ) : null}
          </div>
        ) : null}
        {table.getRowModel().rows.length ? (
          table.getRowModel().rows.map((row) => (
            <article
              key={row.id}
              className={
                row.getIsExpanded()
                  ? "overflow-hidden rounded-2xl border border-primary/50 bg-card shadow-[0_12px_30px_hsl(var(--primary)/0.12)] ring-1 ring-primary/15 transition-all duration-300 ease-smooth"
                  : row.getIsSelected()
                    ? "overflow-hidden rounded-2xl border border-primary/40 bg-primary/[0.03] shadow-sm transition-all duration-300 ease-smooth"
                    : "overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm transition-all duration-300 ease-smooth"
              }
            >
              <div
                className={renderExpandedRow ? "cursor-pointer p-4" : "p-4"}
                onClick={(event) => {
                  if (!renderExpandedRow || (event.target as HTMLElement).closest("a, button, input, select, textarea, [role='checkbox']")) return;
                  row.toggleExpanded();
                }}
              >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  {enableSelection ? (
                    <div className="pt-0.5" onClick={(event) => event.stopPropagation()}>
                      <Checkbox
                        aria-label="Select row"
                        checked={row.getIsSelected()}
                        onCheckedChange={(checked) => row.toggleSelected(Boolean(checked))}
                      />
                    </div>
                  ) : null}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-foreground">
                      {getMobileTitle ? getMobileTitle(row.original) : flexRender(row.getVisibleCells()[0]?.column.columnDef.cell, row.getVisibleCells()[0]?.getContext())}
                    </div>
                    {getMobileDescription ? <div className="mt-1 line-clamp-2 text-xs text-muted-foreground">{getMobileDescription(row.original)}</div> : null}
                  </div>
                </div>
                {getMobileMeta ? <div className="shrink-0">{getMobileMeta(row.original)}</div> : null}
              </div>
              <div className="mt-3.5 grid gap-2 rounded-xl bg-secondary/35 p-2.5 sm:mt-4 sm:gap-2.5 sm:p-3">
                {row.getVisibleCells().slice(getMobileTitle ? 0 : 1).map((cell) => {
                  const header = cell.column.columnDef.header;
                  if (cell.column.id === "actions") return null;
                  return (
                    <div key={cell.id} className="grid grid-cols-[78px_minmax(0,1fr)] items-start gap-2.5 text-sm sm:grid-cols-[98px_minmax(0,1fr)] sm:gap-3">
                      <div className="truncate text-xs font-medium text-muted-foreground">{typeof header === "string" ? header : cell.column.id}</div>
                      <div className="min-w-0 text-foreground">{flexRender(cell.column.columnDef.cell, cell.getContext())}</div>
                    </div>
                  );
                })}
              </div>
              </div>
              {getMobileHref || getMobileActions || renderExpandedRow ? (
                <div className="flex items-center justify-end gap-2 border-t border-border/60 bg-background/45 px-3 py-2.5">
                  {renderExpandedRow ? (
                    <Button type="button" size="sm" variant="ghost" className="mr-auto h-9 rounded-xl px-3 text-muted-foreground" onClick={() => row.toggleExpanded()}>
                      Details <ChevronDown className={row.getIsExpanded() ? "h-4 w-4 rotate-180 transition-transform duration-300 ease-emphasized" : "h-4 w-4 transition-transform duration-300 ease-emphasized"} />
                    </Button>
                  ) : null}
                  {getMobileActions ? getMobileActions(row.original) : null}
                  {getMobileHref ? (
                    <Button asChild size="sm" className="h-9 rounded-xl px-4">
                      <Link to={getMobileHref(row.original)}>
                        View <ArrowUpRight className="h-4 w-4" />
                      </Link>
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {renderExpandedRow ? (
                <div
                  className={row.getIsExpanded() ? "smooth-collapse border-t border-primary/30 bg-primary/[0.025]" : "smooth-collapse border-t border-transparent bg-transparent"}
                  data-open={row.getIsExpanded()}
                  aria-hidden={!row.getIsExpanded()}
                >
                  <div className="overflow-hidden">{renderExpandedRow(row.original)}</div>
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-border/70 bg-card p-8 text-center text-sm text-muted-foreground">{emptyText}</div>
        )}
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-border/50 bg-card/70 p-3 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs font-medium text-muted-foreground sm:text-sm">
          Page {table.getState().pagination.pageIndex + 1} of {table.getPageCount() || 1}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <Select
            value={String(table.getState().pagination.pageSize)}
            onChange={(event) => table.setPageSize(Number(event.target.value))}
            className="h-9 w-[104px] rounded-xl border-border/70 bg-background text-xs sm:h-9 sm:w-[110px]"
          >
            {[10, 20, 50].map((size) => (
              <option key={size} value={size}>
                {size} rows
              </option>
            ))}
          </Select>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} className="h-9 rounded-xl border-border/70 bg-background px-3">
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} className="h-9 rounded-xl border-border/70 bg-background px-3">
              Next
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function tableHtml(headers: string[], rows: string[][]) {
  return `<table><thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((value) => `<td>${escapeHtml(value)}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function startOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(0, 0, 0, 0);
  return next;
}

function endOfDay(date: Date) {
  const next = new Date(date);
  next.setHours(23, 59, 59, 999);
  return next;
}

function dateInRange(value: string | Date | null | undefined, range: DateRange | undefined) {
  if (!range?.from && !range?.to) return true;
  if (!value) return false;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const from = range.from ? startOfDay(range.from).getTime() : Number.NEGATIVE_INFINITY;
  const to = range.to ? endOfDay(range.to).getTime() : range.from ? endOfDay(range.from).getTime() : Number.POSITIVE_INFINITY;
  return date.getTime() >= from && date.getTime() <= to;
}
