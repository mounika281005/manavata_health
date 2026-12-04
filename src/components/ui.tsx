"use client";

import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, MoreHorizontal, Search } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1 className="page-title">{title}</h1>{description && <p className="page-description">{description}</p>}</div>{actions && <div className="heading-actions">{actions}</div>}</div>;
}

export function Panel({ title, subtitle, action, children, className = "", padded = true }: { title?: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
  return <section className={`panel ${className}`}><div className={padded ? "panel-pad" : ""}>{(title || action) && <div className="panel-header"><div>{title && <h2 className="panel-title">{title}</h2>}{subtitle && <div className="panel-subtitle">{subtitle}</div>}</div>{action ?? <button className="panel-menu" aria-label="More options"><MoreHorizontal size={16} /></button>}</div>}{children}</div></section>;
}

export function StatusPill({ status }: { status: string }) {
  const key = status.toLowerCase().replaceAll(" ", "-");
  return <span className={`status-pill status-${key}`}>{status}</span>;
}

export function DemoBadge() { return <span className="demo-badge">DEMO</span>; }

export interface TableColumn<T> {
  key: string;
  label: string;
  render?: (row: T) => ReactNode;
  sortValue?: (row: T) => string | number;
  width?: string;
}

export function DataTable<T>({ columns, rows, rowKey, empty = "No records found", pageSize = 6, onRowClick }: { columns: TableColumn<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: string; pageSize?: number; onRowClick?: (row: T) => void }) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" } | null>(null);
  const ordered = useMemo(() => {
    if (!sort) return rows;
    const column = columns.find((item) => item.key === sort.key);
    if (!column?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const left = column.sortValue!(a);
      const right = column.sortValue!(b);
      const value = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
      return sort.direction === "asc" ? value : -value;
    });
  }, [columns, rows, sort]);
  const pages = Math.max(1, Math.ceil(ordered.length / pageSize));
  const visible = ordered.slice((page - 1) * pageSize, page * pageSize);
  const setSortKey = (column: TableColumn<T>) => {
    if (!column.sortValue) return;
    setSort((old) => old?.key === column.key ? { key: column.key, direction: old.direction === "asc" ? "desc" : "asc" } : { key: column.key, direction: "asc" });
    setPage(1);
  };
  return <>
    <div className="table-wrap"><table><thead><tr>{columns.map((column) => <th key={column.key} style={{ width: column.width }}><button onClick={() => setSortKey(column)} style={{ background: "none", border: 0, color: "inherit", font: "inherit", padding: 0, textTransform: "inherit" }}>{column.label}{sort?.key === column.key ? sort.direction === "asc" ? <ArrowUp size={10} style={{ marginLeft: 4, verticalAlign: "middle" }} /> : <ArrowDown size={10} style={{ marginLeft: 4, verticalAlign: "middle" }} /> : null}</button></th>)}</tr></thead>
    <tbody>{visible.map((row) => { const isDemo = Boolean(row && typeof row === "object" && "isDemo" in row && (row as { isDemo?: unknown }).isDemo === true); return <tr key={rowKey(row)} onClick={() => onRowClick?.(row)} style={onRowClick ? { cursor: "pointer" } : undefined}>{columns.map((column, index) => <td key={column.key}>{column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? "—")}{isDemo && index === 0 && <DemoBadge />}</td>)}</tr>; })}</tbody></table>
    {!visible.length && <div className="empty-state"><Search size={20} /><strong>{empty}</strong><p>Try changing your search or filters.</p></div>}</div>
    <div className="pagination"><span>Showing {ordered.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, ordered.length)} of {ordered.length} records</span><div className="page-btns"><button className="page-btn" aria-label="Previous page" disabled={page === 1} onClick={() => setPage(Math.max(1, page - 1))}><ChevronLeft size={13} /></button>{Array.from({ length: Math.min(pages, 3) }, (_, index) => { const pageNo = pages <= 3 ? index + 1 : Math.min(Math.max(page - 1, 1) + index, pages); return <button key={pageNo} className={`page-btn ${page === pageNo ? "active" : ""}`} onClick={() => setPage(pageNo)}>{pageNo}</button>; })}<button className="page-btn" aria-label="Next page" disabled={page >= pages} onClick={() => setPage(Math.min(pages, page + 1))}><ChevronRight size={13} /></button></div></div>
  </>;
}

export function SearchFilter({ value, onChange, placeholder = "Search records..." }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="filter-search"><Search size={13} /><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} /></label>;
}

export function TabBar({ tabs, active, onChange }: { tabs: string[]; active: string; onChange: (tab: string) => void }) {
  return <div className="tabs" role="tablist">{tabs.map((tab) => <button key={tab} className={`tab ${active === tab ? "active" : ""}`} onClick={() => onChange(tab)} role="tab" aria-selected={active === tab}>{tab}</button>)}</div>;
}

export function Metric({ label, value, icon, change, onClick }: { label: string; value: string | number; icon?: ReactNode; change?: string; onClick?: () => void }) {
  return <div className="kpi-card" onClick={onClick} role={onClick ? "button" : undefined} style={onClick ? { cursor: "pointer" } : undefined}><div className="kpi-top"><span className="kpi-label">{label}</span>{icon && <span className="kpi-icon">{icon}</span>}</div><div className="kpi-value">{value}</div>{change && <div className="kpi-change">↗ {change}</div>}</div>;
}
