"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useOrderItemQuery, useOrderQuery, useReplaceItemMeasurementsMutation, useTemplateQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import type { ItemStatus, LengthUnit } from "@/lib/types";
import { ITEM_ACTION_LABELS, ITEM_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { Alert, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { displayValue } from "@/components/measurements/display";
import { AttachmentsPanel } from "@/components/orders/AttachmentsPanel";
import { DesignSummary } from "@/components/orders/DesignFields";
import { snapshotText } from "@/components/orders/display";
import { GarmentDialog, MeasurementsDialog, StatusDialog } from "@/components/orders/OrderDialogs";
import { ItemStatusBadge, OrderStatusBadge, OverdueBadge } from "@/components/orders/StatusBadges";
import { GarmentProductionPanel } from "@/components/production/GarmentProductionPanel";

const ACTIVE = new Set(["CONFIRMED", "IN_PROGRESS", "READY"]);

function GarmentView() {
  const params = useParams<{ id: string; itemId: string }>();
  const orderId = Number(params.id);
  const itemId = Number(params.itemId);
  const toast = useToast();
  const canView = useCan("ORDER_VIEW");
  const canManage = useCan("ORDER_MANAGE");
  const canProduce = useCan("PRODUCTION_UPDATE");
  const canRecord = useCan("MEASUREMENT_MANAGE");
  const canViewProduction = useCan("PRODUCTION_VIEW");
  const canPlan = useCan("PRODUCTION_MANAGE");
  const skip = !canView || !Number.isFinite(orderId) || !Number.isFinite(itemId);
  const { data: detail, error, isLoading, refetch } = useOrderItemQuery({ orderId, itemId }, { skip });
  const { data: order } = useOrderQuery(orderId, { skip });
  const { data: template } = useTemplateQuery({ garmentTypeId: detail?.item.garmentTypeId ?? 0 }, { skip: !detail });
  const [unit, setUnit] = useState<LengthUnit>();
  const [dialog, setDialog] = useState<{ kind: "status"; target: ItemStatus } | { kind: "measurements" } | { kind: "edit" }>();
  const [replace, { isLoading: refreshing }] = useReplaceItemMeasurementsMutation();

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
  if (isLoading) return <LoadingState />;
  if (error || !detail) {
    return (
      <>
        <PageHeader title="Garment" crumbs={[{ label: "Orders", href: "/orders" }]} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const { item, measurement } = detail;
  const orderOpen = detail.order.status !== "CANCELLED" && detail.order.status !== "DELIVERED";
  const closed = item.status === "DELIVERED" || item.status === "CANCELLED";
  const displayUnit = unit ?? measurement?.summary.unit ?? "IN";
  const choicesFor = (key: string) => template?.fields.find((f) => f.fieldKey === key)?.choices;
  const newer = measurement?.summary.profileLatestVersionNo;
  const close = () => setDialog(undefined);

  const switchToNewer = async () => {
    if (!order || !newer || !measurement?.summary.profileId) return;
    try {
      await replace({
        id: order.id,
        customerId: order.customer.id,
        itemId: item.id,
        body: { measurement: { source: "PROFILE_VERSION", profileId: measurement.summary.profileId, versionNo: newer }, rowVersion: item.rowVersion },
      }).unwrap();
      toast.success(`Measurements updated to version ${newer}.`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Orders", href: "/orders" },
          { label: detail.order.orderNumber, href: `/orders/${detail.order.id}` },
          { label: item.garmentCode },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {`${item.garmentTypeName} × ${item.quantity}`}
            <ItemStatusBadge status={item.status} />
            <OverdueBadge overdue={item.overdue} />
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            <span className="font-mono">{item.garmentCode}</span>
            <span>{`${detail.order.customer.fullName} (${detail.order.customer.customerCode})`}</span>
            <span>{`Due ${formatDate(item.dueDate ?? detail.order.promisedDate)}`}</span>
          </span>
        }
        actions={
          <>
            {canProduce &&
              order &&
              ACTIVE.has(detail.order.status) &&
              item.nextStatuses.map((s) => (
                <Button key={s} variant={s === "ALTERATION" ? "secondary" : "primary"} onClick={() => setDialog({ kind: "status", target: s })}>
                  {ITEM_ACTION_LABELS[s] ?? s}
                </Button>
              ))}
            {canManage && order && orderOpen && !closed && (
              <Button variant="secondary" icon="edit" onClick={() => setDialog({ kind: "edit" })}>
                Edit
              </Button>
            )}
            {detail.order.status !== "DRAFT" && item.status !== "CANCELLED" && (
              <LinkButton variant="secondary" icon="print" href={`/orders/${detail.order.id}/items/${item.id}/job-card`}>
                Job card
              </LinkButton>
            )}
          </>
        }
      />

      {item.status === "CANCELLED" && (
        <div className="mb-5">
          <Alert tone="danger">{`This garment was cancelled${item.cancellationReason ? `: ${item.cancellationReason}` : "."}`}</Alert>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card
            title="Measurements"
            actions={
              <>
                {measurement && (
                  <SegmentedControl
                    label="Display unit"
                    value={displayUnit}
                    onChange={setUnit}
                    options={[
                      { value: "IN", label: "Inches" },
                      { value: "CM", label: "Centimetres" },
                    ]}
                  />
                )}
                {canManage && order && orderOpen && item.measurementsEditable && (
                  <Button size="sm" variant="secondary" icon="ruler" onClick={() => setDialog({ kind: "measurements" })}>
                    {measurement ? "Change" : "Add measurements"}
                  </Button>
                )}
              </>
            }
          >
            {measurement ? (
              <>
                <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-champagne-100 px-5 py-3 text-xs text-charcoal-500">
                  <span>{snapshotText(measurement.summary)}</span>
                  <span>{`Saved by ${measurement.summary.capturedByName} on ${formatDateTime(measurement.summary.createdAt)}`}</span>
                  <span>{`Template revision ${measurement.summary.templateRevision}`}</span>
                </div>
                {newer && (
                  <div className="border-b border-champagne-100 px-5 py-3">
                    <Alert tone="warning">
                      {`The customer's profile now has version ${newer}. This garment keeps version ${measurement.summary.versionNo} unless you switch.`}
                      {canManage && orderOpen && item.measurementsEditable && (
                        <Button size="sm" variant="secondary" className="mt-2 block" loading={refreshing} onClick={switchToNewer}>
                          {`Use version ${newer}`}
                        </Button>
                      )}
                    </Alert>
                  </div>
                )}
                <dl className="grid grid-cols-2 gap-px bg-champagne-100 sm:grid-cols-3" data-testid="snapshot-values">
                  {measurement.values.map((v) => (
                    <div key={v.fieldKey} className="bg-white px-5 py-3">
                      <dt className="text-xs text-charcoal-500">{v.label}</dt>
                      <dd className="mt-0.5 text-lg font-medium tabular-nums text-charcoal-900">{displayValue(v, displayUnit, choicesFor(v.fieldKey))}</dd>
                    </div>
                  ))}
                </dl>
                {measurement.notes && <p className="border-t border-champagne-100 px-5 py-3 text-sm text-charcoal-700">{measurement.notes}</p>}
                {!item.measurementsEditable && (
                  <p className="border-t border-champagne-100 px-5 py-3 text-xs text-charcoal-400">
                    These measurements are locked because work on the garment has started.
                  </p>
                )}
              </>
            ) : (
              <EmptyState icon="ruler" title={item.measurementsNotRequired ? "Measurements not required" : "No measurements added yet"} />
            )}
            {detail.previousMeasurements.length > 0 && (
              <details className="border-t border-champagne-100 px-5 py-3 text-sm">
                <summary className="cursor-pointer text-charcoal-600">{`Earlier measurements (${detail.previousMeasurements.length})`}</summary>
                <ul className="mt-2 space-y-1 text-xs text-charcoal-500">
                  {detail.previousMeasurements.map((s) => (
                    <li key={s.id}>{`${snapshotText(s)} · saved by ${s.capturedByName} on ${formatDateTime(s.createdAt)}`}</li>
                  ))}
                </ul>
              </details>
            )}
          </Card>

          <Card title="Design">
            <div className="p-5">
              <DesignSummary design={item.design} />
            </div>
          </Card>

          {canViewProduction && order && detail.order.status !== "DRAFT" && item.status !== "DRAFT" && (
            <GarmentProductionPanel order={order} item={item} canManage={canPlan} />
          )}

          <AttachmentsPanel
            orderId={detail.order.id}
            customerId={detail.order.customer.id}
            attachments={detail.attachments}
            fixedItemId={item.id}
            canManage={canManage && orderOpen}
            title="Reference images"
          />
        </div>

        <div className="space-y-6">
          <Card title="Production history">
            {detail.history.length === 0 ? (
              <EmptyState icon="history" title="Not in production yet" message="Production starts when the order is confirmed." />
            ) : (
              <ol className="space-y-4 px-5 py-5">
                {detail.history.map((h, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-wine-500 ring-4 ring-wine-50" aria-hidden="true" />
                    <div className="min-w-0 text-sm">
                      <p className="font-medium text-charcoal-800">{ITEM_STATUS_LABELS[h.toStatus]}</p>
                      {h.note && <p className="text-charcoal-600">{h.note}</p>}
                      <p className="text-xs text-charcoal-400">{`${h.changedByName} · ${formatDateTime(h.changedAt)}`}</p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Order">
            <div className="p-5">
              <DescriptionList
                items={[
                  {
                    label: "Order",
                    value: (
                      <Link href={`/orders/${detail.order.id}`} className="font-medium text-wine-700 hover:underline">
                        {detail.order.orderNumber}
                      </Link>
                    ),
                  },
                  { label: "Status", value: <OrderStatusBadge status={detail.order.status} /> },
                  { label: "Priority", value: PRIORITY_LABELS[detail.order.priority] },
                  { label: "Promised delivery", value: formatDate(detail.order.promisedDate) },
                  { label: "Price", value: item.unitPrice != null ? `${formatMoney(item.lineTotal)} (${formatMoney(item.unitPrice)} each)` : "Not set" },
                ]}
              />
            </div>
          </Card>
        </div>
      </div>

      {order && dialog?.kind === "status" && <StatusDialog order={order} item={item} target={dialog.target} onClose={close} />}
      {order && dialog?.kind === "measurements" && <MeasurementsDialog order={order} item={item} canRecord={canRecord} onClose={close} />}
      {order && dialog?.kind === "edit" && <GarmentDialog order={order} item={item} canRecord={canRecord} onClose={close} />}
    </>
  );
}

export default function GarmentPage() {
  return <GarmentView />;
}
