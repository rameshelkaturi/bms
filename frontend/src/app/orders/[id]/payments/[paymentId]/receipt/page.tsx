"use client";

import { useParams } from "next/navigation";
import { useOrderQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDateTime, formatMoney } from "@/lib/format";
import { PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS } from "@/lib/labels";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";

export default function PaymentReceiptPage() {
  const params = useParams<{ id: string; paymentId: string }>();
  const id = Number(params.id);
  const paymentId = Number(params.paymentId);
  const validOrder = /^[1-9]\d*$/.test(params.id) && Number.isSafeInteger(id);
  const validPayment = /^[1-9]\d*$/.test(params.paymentId) && Number.isSafeInteger(paymentId);
  const canView = useCan("ORDER_VIEW");
  const { currentData: order, error, isFetching, refetch } = useOrderQuery(id, {
    skip: !canView || !validOrder || !validPayment,
  });
  const backHref = validOrder ? `/orders/${id}` : "/orders";
  const back = (
    <LinkButton href={backHref} variant="ghost" icon="chevronLeft">
      {validOrder ? "Back to order" : "Back to orders"}
    </LinkButton>
  );
  const payment = order?.payments.find((entry) => entry.id === paymentId);

  if (!canView) {
    return (
      <>
        <PageHeader title="Payment receipt" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isFetching && !order) return <LoadingState />;
  if (error) {
    return (
      <>
        <PageHeader title="Payment receipt" actions={back} />
        <Card><ErrorState error={error} onRetry={refetch} /></Card>
      </>
    );
  }
  if (!order || !payment) {
    return (
      <>
        <PageHeader title="Payment receipt" actions={back} />
        <Card>
          <EmptyState title="Payment not found" message="Open a receipt from the order's payment history." />
        </Card>
      </>
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex flex-wrap justify-between gap-2 print:hidden">
        {back}
        <Button icon="print" onClick={() => window.print()}>Print receipt</Button>
      </div>
      <article className="rounded-xl border border-champagne-200 bg-white p-5 text-sm text-charcoal-800 shadow-card sm:p-8 print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-champagne-200 pb-5">
          <div>
            <p className="font-display text-2xl text-charcoal-900">Threads &amp; Knots</p>
            <p className="text-xs uppercase tracking-[0.18em] text-charcoal-500">Boutique</p>
          </div>
          <div>
            <h1 className="text-lg font-semibold">Payment receipt</h1>
            <p className="font-mono">{`Payment #${payment.id}`}</p>
          </div>
        </header>
        <div className="wrap-anywhere py-5">
          <DescriptionList
            items={[
              { label: "Order", value: order.orderNumber },
              { label: "Customer", value: order.customer.fullName },
              { label: "Received", value: formatDateTime(payment.receivedAt) },
              { label: "Payment type", value: PAYMENT_TYPE_LABELS[payment.type] },
              { label: "Payment method", value: PAYMENT_METHOD_LABELS[payment.method] },
              ...(payment.reference ? [{ label: "Payment reference", value: payment.reference }] : []),
            ]}
          />
        </div>
        <div className="flex justify-between gap-3 border-t border-champagne-200 pt-4 text-base font-semibold">
          <span>Amount received</span>
          <span className="tabular-nums">{formatMoney(payment.amount)}</span>
        </div>
        <footer className="mt-6 text-xs text-charcoal-500">This receipt acknowledges one recorded payment. It is not a tax invoice.</footer>
      </article>
    </div>
  );
}
