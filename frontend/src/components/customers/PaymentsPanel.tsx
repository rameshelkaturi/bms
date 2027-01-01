"use client";

import Link from "next/link";
import { useState } from "react";
import { useCustomerPaymentsQuery } from "@/lib/api";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/Feedback";
import { OrderStatusBadge } from "@/components/orders/StatusBadges";

/** Customer 360 Payments tab (FR-002, UX-05): every payment across the customer's orders. */
export function PaymentsPanel({ customerId }: { customerId: number }) {
  const [page, setPage] = useState(0);
  const { data, error, isLoading, refetch } = useCustomerPaymentsQuery({ customerId, page });

  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <Card>
        <ErrorState error={error} onRetry={refetch} />
      </Card>
    );
  }
  const totals = [
    { label: "Billed (confirmed orders)", value: data.billedAmount },
    { label: "Received (all payments)", value: data.paidAmount },
    { label: "Balance due", value: data.balanceDue },
  ];

  return (
    <div className="space-y-4">
      <dl className="grid gap-4 sm:grid-cols-3">
        {totals.map((t) => (
          <div key={t.label} className="rounded-xl border border-champagne-200 bg-white px-5 py-4">
            <dt className="text-xs text-charcoal-500">{t.label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-charcoal-900">{formatMoney(t.value)}</dd>
          </div>
        ))}
      </dl>
      <Card title="Payments">
        {data.payments.items.length === 0 ? (
          <EmptyState icon="rupee" title="No payments yet" message="Advance and later payments on this customer's orders appear here." />
        ) : (
          <>
            <ul className="divide-y divide-champagne-100">
              {data.payments.items.map((p) => (
                <li key={p.id} className="grid gap-2 px-5 py-3 text-sm sm:grid-cols-[1fr_auto]">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-2">
                      <Link href={`/orders/${p.orderId}`} className="font-medium text-wine-800 hover:underline">
                        {p.orderNumber}
                      </Link>
                      {p.orderStatus === "CANCELLED" && <OrderStatusBadge status={p.orderStatus} />}
                    </span>
                    <span className="block text-xs text-charcoal-500">
                      {`${PAYMENT_TYPE_LABELS[p.type]} · ${PAYMENT_METHOD_LABELS[p.method]}${p.reference ? ` · ${p.reference}` : ""} · ${formatDateTime(p.receivedAt)} · ${p.recordedByName}`}
                    </span>
                  </span>
                  <span className="sm:text-right">
                    <span className="block font-medium tabular-nums">{formatMoney(p.amount)}</span>
                    <Link href={`/orders/${p.orderId}/payments/${p.id}/receipt`} className="text-xs text-wine-700 hover:underline">
                      Receipt
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
            <Pagination page={page} totalPages={data.payments.totalPages} totalItems={data.payments.totalItems} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}
