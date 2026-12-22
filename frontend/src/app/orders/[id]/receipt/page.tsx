"use client";

import { useParams } from "next/navigation";
import { useOrderQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatDateTime, formatMobile, formatMoney } from "@/lib/format";
import { ORDER_CHANNEL_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";

/** Printable order receipt for the customer (SRS 2.5). */
export default function ReceiptPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const canView = useCan("ORDER_VIEW");
  const { data: order, error, isLoading, refetch } = useOrderQuery(id, { skip: !canView || !Number.isFinite(id) });

  if (!canView) {
    return (
      <>
        <PageHeader title="Order receipt" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !order) {
    return (
      <Card>
        <ErrorState error={error} onRetry={refetch} />
      </Card>
    );
  }
  const items = order.items.filter((i) => i.status !== "CANCELLED");

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex justify-between gap-2 print:hidden">
        <LinkButton href={`/orders/${order.id}`} variant="ghost" icon="chevronLeft">
          Back to order
        </LinkButton>
        <Button icon="print" onClick={() => window.print()}>
          Print receipt
        </Button>
      </div>
      <article className="rounded-xl border border-champagne-200 bg-white p-8 text-sm text-charcoal-800 shadow-card print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-champagne-200 pb-5">
          <div>
            <p className="font-display text-2xl text-charcoal-900">Threads &amp; Knots</p>
            <p className="text-xs uppercase tracking-[0.18em] text-charcoal-500">Boutique</p>
          </div>
          <div className="text-right">
            <h1 className="text-lg font-semibold">Order receipt</h1>
            <p className="font-mono">{order.orderNumber}</p>
            <p className="text-charcoal-500">{`Booked ${formatDate(order.orderDate)} · ${ORDER_CHANNEL_LABELS[order.channel]}`}</p>
          </div>
        </header>

        <section className="grid gap-4 border-b border-champagne-200 py-5 sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-charcoal-400">Customer</p>
            <p className="font-medium">{order.customer.fullName}</p>
            <p>{`${order.customer.customerCode} · ${formatMobile(order.customer.mobile)}`}</p>
          </div>
          <div className="sm:text-right">
            <p className="text-xs uppercase tracking-wide text-charcoal-400">Promised delivery</p>
            <p className="font-medium">{formatDate(order.promisedDate)}</p>
          </div>
        </section>

        <table className="mt-5 w-full">
          <thead className="border-b border-champagne-200 text-left text-xs uppercase tracking-wide text-charcoal-500">
            <tr>
              <th scope="col" className="py-2 font-medium">Garment</th>
              <th scope="col" className="py-2 text-right font-medium">Qty</th>
              <th scope="col" className="py-2 text-right font-medium">Rate</th>
              <th scope="col" className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-champagne-100">
            {items.map((i) => (
              <tr key={i.id}>
                <td className="py-2">
                  {i.garmentTypeName}
                  <span className="block font-mono text-xs text-charcoal-400">{`${i.garmentCode} · due ${formatDate(i.dueDate ?? order.promisedDate)}`}</span>
                </td>
                <td className="py-2 text-right tabular-nums">{i.quantity}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(i.unitPrice)}</td>
                <td className="py-2 text-right tabular-nums">{formatMoney(i.lineTotal)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <section className="ml-auto mt-4 w-full max-w-xs space-y-1">
          <div className="flex justify-between">
            <span>Garments total</span>
            <span className="tabular-nums">{formatMoney(order.subtotal)}</span>
          </div>
          {order.discountAmount > 0 && (
            <div className="flex justify-between">
              <span>Discount</span>
              <span className="tabular-nums">{`− ${formatMoney(order.discountAmount)}`}</span>
            </div>
          )}
          <div className="flex justify-between border-t border-champagne-200 pt-1 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatMoney(order.totalAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span>Paid</span>
            <span className="tabular-nums">{formatMoney(order.paidAmount)}</span>
          </div>
          <div className="flex justify-between text-base font-semibold">
            <span>Balance due</span>
            <span className="tabular-nums">{formatMoney(order.balanceDue)}</span>
          </div>
        </section>

        {order.payments.length > 0 && (
          <section className="mt-6">
            <p className="mb-1 text-xs uppercase tracking-wide text-charcoal-400">Payments received</p>
            <ul className="space-y-0.5">
              {order.payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3">
                  <span>{`${formatDateTime(p.receivedAt)} · ${PAYMENT_TYPE_LABELS[p.type]} · ${PAYMENT_METHOD_LABELS[p.method]}${p.reference ? ` · ${p.reference}` : ""}`}</span>
                  <span className="tabular-nums">{formatMoney(p.amount)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <footer className="mt-8 border-t border-champagne-200 pt-4 text-xs text-charcoal-500">
          <p>Please bring this receipt when you collect your garments. This is an order receipt, not a tax invoice.</p>
          <div className="mt-10 flex justify-between gap-6">
            <span className="border-t border-charcoal-300 pt-1">Customer signature</span>
            <span className="border-t border-charcoal-300 pt-1">For Threads &amp; Knots</span>
          </div>
        </footer>
      </article>
    </div>
  );
}
