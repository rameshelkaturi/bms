"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { errorMessage } from "@/lib/errors";
import { Button, Spinner } from "./Button";
import { Icon, type IconName } from "./Icon";

export function Card({ children, className = "", title, actions }: { children: ReactNode; className?: string; title?: ReactNode; actions?: ReactNode }) {
  return (
    <section className={`rounded-xl border border-champagne-200 bg-white shadow-card ${className}`}>
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-champagne-100 px-5 py-3.5">
          {title && <h2 className="text-base font-semibold">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

type Tone = "neutral" | "success" | "warning" | "danger" | "wine";
const tones: Record<Tone, string> = {
  neutral: "bg-charcoal-50 text-charcoal-600 ring-charcoal-200",
  success: "bg-success-50 text-success-700 ring-success-600/25",
  warning: "bg-warning-50 text-warning-600 ring-warning-600/25",
  danger: "bg-danger-50 text-danger-700 ring-danger-600/25",
  wine: "bg-wine-50 text-wine-700 ring-wine-300/50",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${tones[tone]}`}>{children}</span>;
}

export interface Crumb {
  label: string;
  href?: string;
}

export function PageHeader({ title, description, actions, crumbs }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; crumbs?: Crumb[] }) {
  return (
    <div className="mb-6">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center gap-1 text-sm text-charcoal-400">
            {crumbs.map((c, i) => (
              <li key={`${c.label}-${i}`} className="flex items-center gap-1">
                {i > 0 && <Icon name="chevronRight" size={14} />}
                {c.href ? (
                  <Link href={c.href} className="hover:text-wine-700 hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-charcoal-600">
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
          {description && <div className="mt-1 text-sm text-charcoal-500">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon = "info", title, message, action }: { icon?: IconName; title: string; message?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 rounded-full bg-champagne-100 p-3 text-wine-600">
        <Icon name={icon} size={24} />
      </span>
      <p className="font-medium text-charcoal-800">{title}</p>
      {message && <p className="mt-1 max-w-md text-sm text-charcoal-500">{message}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center px-6 py-12 text-center">
      <span className="mb-3 rounded-full bg-danger-50 p-3 text-danger-600">
        <Icon name="alert" size={24} />
      </span>
      <p className="font-medium text-charcoal-800">{"We couldn't load this information"}</p>
      <p className="mt-1 text-sm text-charcoal-500">{errorMessage(error)}</p>
      {onRetry && (
        <Button variant="secondary" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function LoadingState({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 px-6 py-12 text-wine-700">
      <Spinner label={label ?? "Loading…"} />
      <span className="text-sm text-charcoal-500">{label ?? "Loading…"}</span>
    </div>
  );
}

export function Alert({ tone = "info", children }: { tone?: "info" | "warning" | "danger" | "success"; children: ReactNode }) {
  const styles = {
    info: "border-champagne-300 bg-champagne-50 text-charcoal-700",
    warning: "border-warning-600/30 bg-warning-50 text-warning-600",
    danger: "border-danger-600/30 bg-danger-50 text-danger-700",
    success: "border-success-600/30 bg-success-50 text-success-700",
  }[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={`flex gap-2 rounded-lg border px-3 py-2.5 text-sm ${styles}`}>
      <Icon name={tone === "success" ? "check" : tone === "info" ? "info" : "alert"} size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function Pagination({ page, totalPages, totalItems, onPage }: { page: number; totalPages: number; totalItems: number; onPage: (page: number) => void }) {
  if (totalPages <= 1) return <p className="px-5 py-3 text-xs text-charcoal-400">{`${totalItems} records`}</p>;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-champagne-100 px-5 py-3">
      <p className="text-xs text-charcoal-400">{`Page ${page + 1} of ${totalPages} · ${totalItems} records`}</p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" icon="chevronLeft" disabled={page === 0} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button size="sm" variant="secondary" disabled={page + 1 >= totalPages} onClick={() => onPage(page + 1)}>
          Next
          <Icon name="chevronRight" size={16} />
        </Button>
      </div>
    </nav>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { value: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="mb-5 flex gap-1 overflow-x-auto border-b border-champagne-200">
      {tabs.map((tab) => (
        <button
          key={tab.value}
          role="tab"
          type="button"
          id={`tab-${tab.value}`}
          aria-selected={tab.value === value}
          aria-controls={`panel-${tab.value}`}
          onClick={() => onChange(tab.value)}
          className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            tab.value === value ? "border-wine-700 text-wine-800" : "border-transparent text-charcoal-500 hover:text-charcoal-800"
          }`}
        >
          {tab.label}
          {tab.count != null && <span className="ml-1.5 rounded-full bg-champagne-100 px-1.5 text-xs text-charcoal-600">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function DescriptionList({ items }: { items: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs font-medium uppercase tracking-wide text-charcoal-400">{item.label}</dt>
          <dd className="mt-0.5 text-sm text-charcoal-800">{item.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
