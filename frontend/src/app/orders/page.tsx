"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useOrdersQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatMobile, formatMoney } from "@/lib/format";
import type { OrderChannel, OrderStatus } from "@/lib/types";
import { ORDER_CHANNEL_LABELS, ORDER_STATUS_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { LinkButton } from "@/components/ui/Button";
import { CheckboxField, SelectField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { OrderStatusBadge, OverdueBadge, PriorityBadge } from "@/components/orders/StatusBadges";

const STATUSES: (OrderStatus | "OPEN")[] = ["OPEN", "DRAFT", "CONFIRMED", "IN_PROGRESS", "READY", "DELIVERED", "CANCELLED"];
const SORTS: { value: string; label: string }[] = [
  { value: "createdAt,desc", label: "Newest first" },
  { value: "promisedDate", label: "Delivery date (soonest)" },
  { value: "orderNumber,desc", label: "Order number" },
  { value: "totalAmount,desc", label: "Highest total" },
];

function OrdersView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canView = useCan("ORDER_VIEW");
  const canManage = useCan("ORDER_MANAGE");

  const q = params.get("q") ?? "";
  const status = (params.get("status") as OrderStatus | "OPEN" | null) ?? "";
  const channel = (params.get("channel") as OrderChannel | null) ?? "";
  const overdue = params.get("overdue") === "true";
  const sort = params.get("sort") || "createdAt,desc";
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

  const { data, error, isFetching, isLoading, refetch } = useOrdersQuery(
    { q: q || undefined, status: status || undefined, channel: channel || undefined, overdue: overdue || undefined, sort, page, size: 20 },
    { skip: !canView },
  );

  if (!canView) {
    return (
      <>
        <PageHeader title="Orders" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const filtered = !!(q || status || channel || overdue);

  return (
    <>
      <PageHeader
        title="Orders"
        description="Walk-in and online orders, their garments and payments."
        actions={canManage && <LinkButton href="/orders/new" icon="plus">New order</LinkButton>}
      />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
          <div className="relative">
            <label htmlFor="order-search" className="sr-only">
              Search orders
            </label>
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <input
              id="order-search"
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Order number, customer name, mobile or code"
              className="h-10 w-full rounded-lg border border-charcoal-200 bg-white pl-10 pr-3 text-sm placeholder:text-charcoal-300 focus:border-wine-400 focus:outline-none focus:ring-2 focus:ring-wine-200"
            />
          </div>
          <SelectField label={<span className="sr-only">Status</span>} value={status} onChange={(e) => update({ status: e.target.value })}>
            <option value="">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "OPEN" ? "Open (not delivered)" : ORDER_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Channel</span>} value={channel} onChange={(e) => update({ channel: e.target.value })}>
            <option value="">All channels</option>
            {(Object.keys(ORDER_CHANNEL_LABELS) as OrderChannel[]).map((c) => (
              <option key={c} value={c}>
                {ORDER_CHANNEL_LABELS[c]}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Sort by</span>} value={sort} onChange={(e) => update({ sort: e.target.value === "createdAt,desc" ? undefined : e.target.value })}>
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </SelectField>
          <CheckboxField label="Overdue only" checked={overdue} onChange={(e) => update({ overdue: e.target.checked ? "true" : undefined })} className="md:col-span-4" />
        </div>

        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState
            icon="orders"
            title={filtered ? "No orders match these filters" : "No orders yet"}
            message={filtered ? "Try a different search or clear the filters." : "Book the first order for a customer."}
            action={canManage && !filtered && <LinkButton href="/orders/new" icon="plus">New order</LinkButton>}
          />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
            <table className="hidden w-full text-sm md:table">
              <caption className="sr-only">Orders</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Order</th>
                  <th scope="col" className="px-5 py-3 font-medium">Customer</th>
                  <th scope="col" className="px-5 py-3 font-medium">Garments</th>
                  <th scope="col" className="px-5 py-3 font-medium">Delivery</th>
                  <th scope="col" className="px-5 py-3 font-medium">Status</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Total</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {data.items.map((o) => (
                  <tr key={o.id} className="hover:bg-champagne-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/orders/${o.id}`} className="font-medium text-wine-800 hover:underline">
                        {o.orderNumber}
                      </Link>
                      <span className="block text-xs text-charcoal-400">{`${formatDate(o.orderDate)} · ${ORDER_CHANNEL_LABELS[o.channel]}`}</span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="block text-charcoal-800">{o.customerName}</span>
                      <span className="block text-xs text-charcoal-400">{`${o.customerCode} · ${formatMobile(o.customerMobile)}`}</span>
                    </td>
                    <td className="px-5 py-3 tabular-nums text-charcoal-600">{o.status === "DRAFT" ? o.garmentCount : `${o.deliveredCount}/${o.garmentCount} delivered`}</td>
                    <td className="px-5 py-3 text-charcoal-600">{formatDate(o.promisedDate)}</td>
                    <td className="px-5 py-3">
                      <span className="flex flex-wrap gap-1">
                        <OrderStatusBadge status={o.status} />
                        <PriorityBadge priority={o.priority} />
                        <OverdueBadge overdue={o.overdue} />
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums">{formatMoney(o.totalAmount)}</td>
                    <td className={`px-5 py-3 text-right tabular-nums ${o.balanceDue > 0 ? "font-medium text-charcoal-900" : "text-charcoal-400"}`}>{formatMoney(o.balanceDue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-champagne-100 md:hidden">
              {data.items.map((o) => (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="block px-4 py-3">
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-medium text-wine-800">{o.orderNumber}</span>
                      <OrderStatusBadge status={o.status} />
                    </span>
                    <span className="block text-sm text-charcoal-700">{o.customerName}</span>
                    <span className="block text-xs text-charcoal-400">{`Delivery ${formatDate(o.promisedDate)} · Balance ${formatMoney(o.balanceDue)}`}</span>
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

export default function OrdersPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <OrdersView />
    </Suspense>
  );
}
