"use client";

import Link from "next/link";
import { useCustomerOrdersQuery } from "@/lib/api";
import { formatDate, formatMoney } from "@/lib/format";
import { Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { LinkButton } from "@/components/ui/Button";
import { OrderStatusBadge, OverdueBadge } from "./StatusBadges";

/** Customer 360 Orders tab (FR-002, UX-05). */
export function CustomerOrders({ customerId, canCreate }: { customerId: number; canCreate: boolean }) {
  const { data, error, isLoading, refetch } = useCustomerOrdersQuery({ customerId });
  const action = canCreate && (
    <LinkButton size="sm" icon="plus" href={`/orders/new?customerId=${customerId}`}>
      New order
    </LinkButton>
  );
  return (
    <Card title="Orders" actions={action}>
      {isLoading ? (
        <LoadingState />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState icon="orders" title="No orders yet" message="Orders booked for this customer appear here." />
      ) : (
        <ul className="divide-y divide-champagne-100">
          {data.items.map((o) => (
            <li key={o.id}>
              <Link href={`/orders/${o.id}`} className="grid gap-2 px-5 py-3 hover:bg-champagne-50 sm:grid-cols-[1fr_auto]">
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-wine-800">{o.orderNumber}</span>
                    <OrderStatusBadge status={o.status} />
                    <OverdueBadge overdue={o.overdue} />
                  </span>
                  <span className="block text-xs text-charcoal-500">
                    {`Booked ${formatDate(o.orderDate)} · ${o.garmentCount} garment(s) · delivery ${formatDate(o.promisedDate)}`}
                  </span>
                </span>
                <span className="text-sm sm:text-right">
                  <span className="block tabular-nums">{formatMoney(o.totalAmount)}</span>
                  {o.balanceDue > 0 && <span className="block text-xs text-charcoal-500">{`Balance ${formatMoney(o.balanceDue)}`}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
