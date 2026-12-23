"use client";

import { useParams } from "next/navigation";
import { attachmentUrl, useGarmentProductionQuery, useOrderItemQuery, useTemplateQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import { ITEM_STATUS_LABELS, PRIORITY_LABELS, TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { displayValue } from "@/components/measurements/display";
import { DesignSummary } from "@/components/orders/DesignFields";
import { snapshotText } from "@/components/orders/display";

/** Printable job card for production (FR-012). Shows no prices or payments. */
export default function JobCardPage() {
  const params = useParams<{ id: string; itemId: string }>();
  const orderId = Number(params.id);
  const itemId = Number(params.itemId);
  const canView = useCan("ORDER_VIEW");
  const canViewProduction = useCan("PRODUCTION_VIEW");
  const { data, error, isLoading, refetch } = useOrderItemQuery({ orderId, itemId }, { skip: !canView || !Number.isFinite(orderId) || !Number.isFinite(itemId) });
  const { data: template } = useTemplateQuery({ garmentTypeId: data?.item.garmentTypeId ?? 0 }, { skip: !data });
  const { data: production } = useGarmentProductionQuery({ orderId, itemId }, { skip: !data || !canViewProduction || data.order.status === "DRAFT" });

  if (!canView) {
    return (
      <>
        <PageHeader title="Job card" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <Card>
        <ErrorState error={error} onRetry={refetch} />
      </Card>
    );
  }
  const { item, order, measurement } = data;
  const unit = measurement?.summary.unit ?? "IN";
  const images = data.attachments.filter((a) => a.contentType.startsWith("image/"));

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex justify-between gap-2 print:hidden">
        <LinkButton href={`/orders/${order.id}/items/${item.id}`} variant="ghost" icon="chevronLeft">
          Back to garment
        </LinkButton>
        <Button icon="print" onClick={() => window.print()}>
          Print job card
        </Button>
      </div>
      <article className="rounded-xl border border-champagne-200 bg-white p-8 text-sm text-charcoal-800 shadow-card print:border-0 print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-charcoal-800 pb-4">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-charcoal-500">Threads &amp; Knots · Job card</p>
            <h1 className="font-mono text-2xl font-semibold">{item.garmentCode}</h1>
            <p className="text-lg">{`${item.garmentTypeName} × ${item.quantity}`}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-right">
            <dt className="text-charcoal-500">Due</dt>
            <dd className="font-semibold">{formatDate(item.dueDate ?? order.promisedDate)}</dd>
            <dt className="text-charcoal-500">Priority</dt>
            <dd className="font-semibold">{PRIORITY_LABELS[order.priority]}</dd>
            <dt className="text-charcoal-500">Order</dt>
            <dd className="font-mono">{order.orderNumber}</dd>
            <dt className="text-charcoal-500">Customer</dt>
            <dd>{`${order.customer.customerCode} · ${order.customer.fullName}`}</dd>
            <dt className="text-charcoal-500">Status</dt>
            <dd>{ITEM_STATUS_LABELS[item.status]}</dd>
          </dl>
        </header>

        <section className="py-5">
          <h2 className="mb-3 text-base font-semibold">Design</h2>
          <DesignSummary design={item.design} />
        </section>

        <section className="border-t border-champagne-200 py-5">
          <h2 className="mb-1 text-base font-semibold">{`Measurements (${unit === "IN" ? "inches" : "centimetres"})`}</h2>
          {measurement ? (
            <>
              <p className="mb-3 text-xs text-charcoal-500">{`${snapshotText(measurement.summary)} · saved ${formatDateTime(measurement.summary.createdAt)}`}</p>
              <table className="w-full">
                <tbody className="divide-y divide-champagne-100">
                  {measurement.values.map((v) => (
                    <tr key={v.fieldKey}>
                      <th scope="row" className="py-1.5 text-left font-normal text-charcoal-600">
                        {v.label}
                      </th>
                      <td className="py-1.5 text-right text-base font-semibold tabular-nums">{displayValue(v, unit, template?.fields.find((f) => f.fieldKey === v.fieldKey)?.choices)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {measurement.notes && <p className="mt-2 text-charcoal-600">{measurement.notes}</p>}
            </>
          ) : (
            <p className="text-charcoal-500">{item.measurementsNotRequired ? "Measurements not required for this garment." : "No measurements recorded."}</p>
          )}
        </section>

        {images.length > 0 && (
          <section className="border-t border-champagne-200 py-5">
            <h2 className="mb-3 text-base font-semibold">Reference images</h2>
            <div className="grid grid-cols-3 gap-3">
              {images.map((a) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={a.id} src={attachmentUrl(order.id, a.id)} alt={a.caption ?? a.fileName} className="h-40 w-full rounded border border-champagne-200 object-cover" />
              ))}
            </div>
          </section>
        )}

        {order.notes && (
          <section className="border-t border-champagne-200 py-5">
            <h2 className="mb-1 text-base font-semibold">Order notes</h2>
            <p className="whitespace-pre-line">{order.notes}</p>
          </section>
        )}

        <section className="border-t border-champagne-200 py-5">
          <h2 className="mb-2 text-base font-semibold">Production</h2>
          {production && production.tasks.some((t) => t.status !== "CANCELLED") && (
            <table className="mb-4 w-full">
              <caption className="sr-only">Assigned work</caption>
              <thead className="text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="py-1 font-medium">Work</th>
                  <th scope="col" className="py-1 font-medium">Tailor</th>
                  <th scope="col" className="py-1 font-medium">Due</th>
                  <th scope="col" className="py-1 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {production.tasks
                  .filter((t) => t.status !== "CANCELLED")
                  .map((t) => (
                    <tr key={t.id}>
                      <td className="py-1.5">{`${TASK_TYPE_LABELS[t.type]}${t.instructions ? ` — ${t.instructions}` : ""}`}</td>
                      <td className="py-1.5">{t.assigneeName ?? "Not assigned"}</td>
                      <td className="py-1.5">{formatDate(t.dueDate)}</td>
                      <td className="py-1.5">{TASK_STATUS_LABELS[t.status]}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          )}
          <table className="w-full">
            <thead className="text-left text-xs uppercase tracking-wide text-charcoal-500">
              <tr>
                <th scope="col" className="py-1 font-medium">Stage</th>
                <th scope="col" className="py-1 font-medium">By</th>
                <th scope="col" className="py-1 font-medium">When</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-champagne-100">
              {data.history.map((h, i) => (
                <tr key={i}>
                  <td className="py-1.5">{`${ITEM_STATUS_LABELS[h.toStatus]}${h.note ? ` — ${h.note}` : ""}`}</td>
                  <td className="py-1.5">{h.changedByName}</td>
                  <td className="py-1.5">{formatDateTime(h.changedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-10 grid grid-cols-3 gap-6 text-xs text-charcoal-500">
            <span className="border-t border-charcoal-300 pt-1">Cutting</span>
            <span className="border-t border-charcoal-300 pt-1">Stitching</span>
            <span className="border-t border-charcoal-300 pt-1">Quality check</span>
          </div>
        </section>
      </article>
    </div>
  );
}
