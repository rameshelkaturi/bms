"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useCustomersQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatMobile, formatMoney } from "@/lib/format";
import type { CustomerSource, StatusFilter } from "@/lib/types";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { LinkButton } from "@/components/ui/Button";
import { SelectField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { SOURCES } from "@/components/customers/options";
import { CUSTOMER_SORT_LABELS, SOURCE_LABELS } from "@/lib/labels";

const SORTS = ["fullName", "createdAt,desc", "customerCode", "updatedAt,desc"] as const;

function CustomersView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canManage = useCan("CUSTOMER_MANAGE");
  const canView = useCan("CUSTOMER_VIEW");
  const showOrders = useCan("ORDER_VIEW");

  const q = params.get("q") ?? "";
  const status = (params.get("status") as StatusFilter) || "ACTIVE";
  const source = (params.get("source") as CustomerSource) || "";
  const sort = params.get("sort") || "fullName";
  const page = Math.max(0, Number(params.get("page")) || 0);

  const [term, setTerm] = useState(q);
  const [syncedQ, setSyncedQ] = useState(q);
  if (q !== syncedQ) {
    setSyncedQ(q);
    if (q !== term.trim()) setTerm(q);
  }

  const update = (changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || v === "" || (k === "page" && v === 0)) next.delete(k);
      else next.set(k, String(v));
    }
    if (!("page" in changes)) next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed === q) return;
    const timer = setTimeout(() => update({ q: trimmed }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const { data, error, isFetching, isLoading, refetch } = useCustomersQuery(
    { q: q || undefined, status, source, sort, page, size: 20 },
    { skip: !canView },
  );

  if (!canView) {
    return (
      <>
        <PageHeader title="Customers" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Customers"
        description="Search, register and manage boutique customers."
        actions={canManage && <LinkButton href="/customers/new" icon="plus">New customer</LinkButton>}
      />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 md:grid-cols-[1fr_auto_auto_auto]">
          <div className="relative">
            <label htmlFor="customer-search" className="sr-only">
              Search customers
            </label>
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <input
              id="customer-search"
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Name, mobile, email or code"
              className="h-10 w-full rounded-lg border border-charcoal-200 bg-white pl-10 pr-3 text-sm placeholder:text-charcoal-300 focus:border-wine-400 focus:outline-none focus:ring-2 focus:ring-wine-200"
            />
          </div>
          <SelectField label={<span className="sr-only">Status</span>} value={status} onChange={(e) => update({ status: e.target.value === "ACTIVE" ? undefined : e.target.value })}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ALL">All</option>
          </SelectField>
          <SelectField label={<span className="sr-only">Source</span>} value={source} onChange={(e) => update({ source: e.target.value })}>
            <option value="">All sources</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Sort by</span>} value={sort} onChange={(e) => update({ sort: e.target.value === "fullName" ? undefined : e.target.value })}>
            {SORTS.map((s) => (
              <option key={s} value={s}>
                {CUSTOMER_SORT_LABELS[s.split(",")[0] ?? s]}
              </option>
            ))}
          </SelectField>
        </div>

        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon="customers"
            title={q ? "No customers match your search" : "No customers yet"}
            message={q ? "Try a different name, mobile number or customer code, or change the filters." : "Add your first customer to start recording measurements."}
            action={canManage && !q && <LinkButton href="/customers/new" icon="plus">New customer</LinkButton>}
          />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
            <table className="hidden w-full text-sm md:table">
              <caption className="sr-only">Customers</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Name</th>
                  <th scope="col" className="px-5 py-3 font-medium">Code</th>
                  <th scope="col" className="px-5 py-3 font-medium">Mobile</th>
                  <th scope="col" className="px-5 py-3 font-medium">Source</th>
                  <th scope="col" className="px-5 py-3 font-medium">Since</th>
                  {showOrders && (
                    <>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Orders</th>
                      <th scope="col" className="px-5 py-3 font-medium">Last order</th>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Balance</th>
                    </>
                  )}
                  <th scope="col" className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-champagne-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/customers/${c.id}`} className="font-medium text-wine-800 hover:underline">
                        {c.fullName}
                      </Link>
                      {c.email && <span className="block text-xs text-charcoal-400">{c.email}</span>}
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-charcoal-600">{c.customerCode}</td>
                    <td className="px-5 py-3 tabular-nums">{formatMobile(c.mobile)}</td>
                    <td className="px-5 py-3 text-charcoal-600">{SOURCE_LABELS[c.source]}</td>
                    <td className="px-5 py-3 text-charcoal-600">{formatDate(c.createdAt)}</td>
                    {showOrders && (
                      <>
                        <td className="px-5 py-3 text-right tabular-nums text-charcoal-600">{c.orderCount ?? 0}</td>
                        <td className="px-5 py-3 text-charcoal-600">{formatDate(c.lastOrderDate)}</td>
                        <td className={`px-5 py-3 text-right tabular-nums ${c.balanceDue ? "font-medium text-charcoal-900" : "text-charcoal-400"}`}>{formatMoney(c.balanceDue ?? 0)}</td>
                      </>
                    )}
                    <td className="px-5 py-3">
                      <Badge tone={c.active ? "success" : "neutral"}>{c.active ? "Active" : "Inactive"}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-champagne-100 md:hidden">
              {data.items.map((c) => (
                <li key={c.id}>
                  <Link href={`/customers/${c.id}`} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-wine-800">{c.fullName}</span>
                      <span className="block text-xs text-charcoal-400">
                        {c.customerCode} · {formatMobile(c.mobile)}
                      </span>
                    </span>
                    {!c.active && <Badge>Inactive</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(p) => update({ page: p })} />
          </div>
        )}
      </Card>
    </>
  );
}

export default function CustomersPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CustomersView />
    </Suspense>
  );
}
