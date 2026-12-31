"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useCancelOrderItemMutation, useCancelOrderMutation, useOrderQuery, useRemoveOrderItemMutation, useReopenOrderMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, isConflict } from "@/lib/errors";
import { formatDate, formatDateTime, formatMobile, formatMoney } from "@/lib/format";
import type { ItemStatus, Order, OrderItem } from "@/lib/types";
import { ITEM_ACTION_LABELS, ORDER_CHANNEL_LABELS, PAYMENT_METHOD_LABELS, PAYMENT_TYPE_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { Alert, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { TextAreaField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { AttachmentsPanel } from "@/components/orders/AttachmentsPanel";
import { itemMeasurementText, needsMeasurements } from "@/components/orders/display";
import {
  ConfirmOrderDialog,
  EditOrderDialog,
  GarmentDialog,
  MeasurementsDialog,
  PaymentDialog,
  ReasonDialog,
  StatusDialog,
} from "@/components/orders/OrderDialogs";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { ItemStatusBadge, OrderStatusBadge, OverdueBadge, PaymentStatusBadge, PriorityBadge } from "@/components/orders/StatusBadges";

type DialogState =
  | { kind: "edit" }
  | { kind: "confirm" }
  | { kind: "payment" }
  | { kind: "cancel" }
  | { kind: "reopen" }
  | { kind: "addGarment" }
  | { kind: "editGarment"; item: OrderItem }
  | { kind: "measurements"; item: OrderItem }
  | { kind: "status"; item: OrderItem; target: ItemStatus }
  | { kind: "cancelGarment"; item: OrderItem }
  | { kind: "removeGarment"; item: OrderItem };

const ACTIVE = new Set(["CONFIRMED", "IN_PROGRESS", "READY"]);

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "text-base font-semibold text-charcoal-900" : "text-charcoal-600"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

function GarmentRow({
  order,
  item,
  canManage,
  canCancel,
  canProduce,
  onAction,
}: {
  order: Order;
  item: OrderItem;
  canManage: boolean;
  canCancel: boolean;
  canProduce: boolean;
  onAction: (d: DialogState) => void;
}) {
  const open = order.status !== "CANCELLED" && order.status !== "DELIVERED";
  const closed = item.status === "DELIVERED" || item.status === "CANCELLED";
  const design = [item.design.style, item.design.fabric, item.design.colour].filter(Boolean).join(" · ");
  const missing = needsMeasurements(item);
  return (
    <li className={`px-5 py-4 ${item.status === "CANCELLED" ? "bg-charcoal-50/60" : ""}`} data-testid={`garment-${item.itemNo}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/orders/${order.id}/items/${item.id}`} className="font-medium text-wine-800 hover:underline">
            {`${item.garmentTypeName} × ${item.quantity}`}
          </Link>
          <p className="font-mono text-xs text-charcoal-400">{item.garmentCode}</p>
          {design && <p className="mt-1 text-sm text-charcoal-600">{design}</p>}
          <p className={`mt-1 text-xs ${missing ? "font-medium text-danger-600" : "text-charcoal-500"}`}>{`Measurements: ${itemMeasurementText(item)}`}</p>
          {item.measurement?.profileLatestVersionNo && item.measurementsEditable && (
            <p className="text-xs text-warning-600">{`A newer saved version (V${item.measurement.profileLatestVersionNo}) is available.`}</p>
          )}
          <p className="text-xs text-charcoal-500">
            {`Due ${formatDate(item.dueDate ?? order.promisedDate)}`}
            {item.attachmentCount > 0 && ` · ${item.attachmentCount} file(s)`}
          </p>
          {item.cancellationReason && <p className="text-xs text-danger-700">{`Cancelled: ${item.cancellationReason}`}</p>}
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className="flex flex-wrap justify-end gap-1">
            <ItemStatusBadge status={item.status} />
            <OverdueBadge overdue={item.overdue} />
          </span>
          <span className="text-sm font-medium tabular-nums">{item.unitPrice != null ? formatMoney(item.lineTotal) : "Price not set"}</span>
          {item.unitPrice != null && item.quantity > 1 && <span className="text-xs text-charcoal-400">{`${formatMoney(item.unitPrice)} each`}</span>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {canProduce &&
          ACTIVE.has(order.status) &&
          item.nextStatuses.map((s) => (
            <Button key={s} size="sm" variant={s === "ALTERATION" ? "secondary" : "primary"} onClick={() => onAction({ kind: "status", item, target: s })}>
              {ITEM_ACTION_LABELS[s] ?? s}
            </Button>
          ))}
        {canManage && open && !closed && (
          <Button size="sm" variant="secondary" icon="edit" onClick={() => onAction({ kind: "editGarment", item })}>
            Edit
          </Button>
        )}
        {canManage && open && item.measurementsEditable && (
          <Button size="sm" variant={missing ? "primary" : "secondary"} icon="ruler" onClick={() => onAction({ kind: "measurements", item })}>
            {item.measurement ? "Change measurements" : "Add measurements"}
          </Button>
        )}
        {order.status === "DRAFT" && canManage && order.items.length > 1 && (
          <Button size="sm" variant="ghost" icon="trash" onClick={() => onAction({ kind: "removeGarment", item })}>
            Remove
          </Button>
        )}
        {order.status !== "DRAFT" && canCancel && open && !closed && (
          <Button size="sm" variant="ghost" onClick={() => onAction({ kind: "cancelGarment", item })}>
            Cancel garment
          </Button>
        )}
        <LinkButton size="sm" variant="ghost" href={`/orders/${order.id}/items/${item.id}`}>
          Details
        </LinkButton>
      </div>
    </li>
  );
}

function OrderView() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const toast = useToast();
  const canView = useCan("ORDER_VIEW");
  const canManage = useCan("ORDER_MANAGE");
  const canCancel = useCan("ORDER_CANCEL");
  const canProduce = useCan("PRODUCTION_UPDATE");
  const canPay = useCan("PAYMENT_MANAGE");
  const canRecord = useCan("MEASUREMENT_MANAGE");
  const canSeeCustomer = useCan("CUSTOMER_VIEW");
  const { data: order, error, isLoading, refetch } = useOrderQuery(id, { skip: !canView || !Number.isFinite(id) });
  const [dialog, setDialog] = useState<DialogState>();
  const [reopenReason, setReopenReason] = useState("");
  const [cancelOrder, { isLoading: cancelling }] = useCancelOrderMutation();
  const [reopenOrder, { isLoading: reopening }] = useReopenOrderMutation();
  const [cancelItem, { isLoading: cancellingItem }] = useCancelOrderItemMutation();
  const [removeItem, { isLoading: removing }] = useRemoveOrderItemMutation();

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
  if (error || !order) {
    return (
      <>
        <PageHeader title="Orders" crumbs={[{ label: "Orders", href: "/orders" }]} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const close = () => setDialog(undefined);
  const run = async (action: () => Promise<unknown>, success: string) => {
    try {
      await action();
      toast.success(success);
      close();
    } catch (err) {
      toast.error(errorMessage(err));
      if (isConflict(err)) {
        close();
        refetch();
      }
    }
  };

  const draft = order.status === "DRAFT";
  const cancelled = order.status === "CANCELLED";
  const open = !cancelled && order.status !== "DELIVERED";
  const activeItems = order.items.filter((i) => i.status !== "CANCELLED");
  const delivered = activeItems.filter((i) => i.status === "DELIVERED").length;
  const ref = { id: order.id, customerId: order.customer.id };

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Orders", href: "/orders" }, { label: order.orderNumber }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {order.orderNumber}
            <OrderStatusBadge status={order.status} />
            <PriorityBadge priority={order.priority} />
            <OverdueBadge overdue={order.overdue} />
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            {canSeeCustomer ? (
              <Link href={`/customers/${order.customer.id}?tab=orders`} className="font-medium text-wine-700 hover:underline">
                {order.customer.fullName}
              </Link>
            ) : (
              <span className="font-medium">{order.customer.fullName}</span>
            )}
            <span className="font-mono">{order.customer.customerCode}</span>
            <span>{formatMobile(order.customer.mobile)}</span>
            <span>{ORDER_CHANNEL_LABELS[order.channel]}</span>
          </span>
        }
        actions={
          <>
            {draft && canManage && (
              <Button icon="check" onClick={() => setDialog({ kind: "confirm" })}>
                Confirm order
              </Button>
            )}
            {!draft && !cancelled && canPay && order.balanceDue > 0 && (
              <Button icon="rupee" onClick={() => setDialog({ kind: "payment" })}>
                Record payment
              </Button>
            )}
            {open && canManage && (
              <Button variant="secondary" icon="edit" onClick={() => setDialog({ kind: "edit" })}>
                Edit details
              </Button>
            )}
            {!draft && !cancelled && (
              <LinkButton variant="secondary" icon="print" href={`/orders/${order.id}/receipt`}>
                Receipt
              </LinkButton>
            )}
            {open && canCancel && (
              <Button variant="ghost" onClick={() => setDialog({ kind: "cancel" })}>
                Cancel order
              </Button>
            )}
            {cancelled && canCancel && (
              <Button
                onClick={() => {
                  setReopenReason("");
                  setDialog({ kind: "reopen" });
                }}
              >
                Reopen order
              </Button>
            )}
          </>
        }
      />

      <div className="mb-5 space-y-3">
        {draft && (
          <Alert tone="info">
            This is a draft. Add prices, measurements and the delivery date, then confirm it to start production.
          </Alert>
        )}
        {cancelled && (
          <Alert tone="danger">
            {`Cancelled on ${formatDateTime(order.cancelledAt)}${order.cancellationReason ? `: ${order.cancellationReason}` : ""}.`}
            {order.paidAmount > 0 && <span className="block">{`${formatMoney(order.paidAmount)} was received for this order. Refunds are handled with billing.`}</span>}
          </Alert>
        )}
        {!order.customer.active && <Alert tone="warning">This customer is inactive. Existing garments can continue, but no garments can be added.</Alert>}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <Card
            title={`Garments (${activeItems.length})${!draft && activeItems.length ? ` · ${delivered} delivered` : ""}`}
            actions={
              canManage &&
              open &&
              order.customer.active && (
                <Button size="sm" icon="plus" onClick={() => setDialog({ kind: "addGarment" })}>
                  Add garment
                </Button>
              )
            }
          >
            <ul className="divide-y divide-champagne-100">
              {order.items.map((item) => (
                <GarmentRow key={item.id} order={order} item={item} canManage={canManage} canCancel={canCancel} canProduce={canProduce} onAction={setDialog} />
              ))}
            </ul>
          </Card>
          <AttachmentsPanel orderId={order.id} customerId={order.customer.id} attachments={order.attachments} items={order.items} canManage={canManage && open} />
          <OrderTimeline orderId={order.id} />
        </div>

        <div className="space-y-6">
          <Card title={<span className="flex items-center gap-2">Payment summary {!draft && <PaymentStatusBadge status={order.paymentStatus} />}</span>}>
            <div className="space-y-2 p-5 text-sm">
              <SummaryRow label="Garments total" value={formatMoney(order.subtotal)} />
              {order.discountAmount > 0 && <SummaryRow label="Discount" value={`− ${formatMoney(order.discountAmount)}`} />}
              <SummaryRow label="Order total" value={formatMoney(order.totalAmount)} strong />
              <SummaryRow label="Paid" value={formatMoney(order.paidAmount)} />
              {!cancelled && <SummaryRow label="Balance due" value={formatMoney(order.balanceDue)} strong />}
            </div>
            {!draft && (
              <section className="border-t border-champagne-100" aria-labelledby="payment-history">
                <h3 id="payment-history" className="px-5 pt-4 text-sm font-semibold">Payment history</h3>
                {order.payments.length === 0 ? (
                  <p className="px-5 py-3 text-sm text-charcoal-500">No payments recorded.</p>
                ) : (
                  <ul className="divide-y divide-champagne-100">
                    {order.payments.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-start justify-between gap-2 px-5 py-3 text-sm">
                        <div className="min-w-0 wrap-anywhere">
                          <span className="block font-medium text-charcoal-800">{`${PAYMENT_TYPE_LABELS[p.type]} · ${PAYMENT_METHOD_LABELS[p.method]}`}</span>
                          <span className="block text-xs text-charcoal-500">
                            {`${formatDateTime(p.receivedAt)} · ${p.recordedByName}${p.reference ? ` · Ref ${p.reference}` : ""}`}
                          </span>
                          <Link
                            href={`/orders/${order.id}/payments/${p.id}/receipt`}
                            className="mt-1 inline-block text-xs font-medium text-wine-800 underline"
                            aria-label={`View receipt for ${PAYMENT_TYPE_LABELS[p.type].toLowerCase()} #${p.id}`}
                          >
                            View payment receipt
                          </Link>
                        </div>
                        <span className="font-medium tabular-nums">{formatMoney(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </Card>

          <Card title="Order details">
            <div className="p-5">
              <DescriptionList
                items={[
                  { label: "Order date", value: formatDate(order.orderDate) },
                  { label: "Promised delivery", value: formatDate(order.promisedDate) },
                  { label: "Channel", value: ORDER_CHANNEL_LABELS[order.channel] },
                  { label: "Priority", value: PRIORITY_LABELS[order.priority] },
                  { label: "Confirmed", value: formatDateTime(order.confirmedAt) },
                  { label: "Last updated", value: formatDateTime(order.updatedAt) },
                ]}
              />
              {order.notes && (
                <div className="mt-5 rounded-lg bg-champagne-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-charcoal-400">Notes</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-charcoal-700">{order.notes}</p>
                </div>
              )}
            </div>
          </Card>
          {!draft && !cancelled && (
            <Card title="Job cards">
              <ul className="divide-y divide-champagne-100">
                {activeItems.map((i) => (
                  <li key={i.id}>
                    <Link href={`/orders/${order.id}/items/${i.id}/job-card`} className="flex items-center justify-between gap-3 px-5 py-3 text-sm hover:bg-champagne-50">
                      <span>{`${i.garmentCode} · ${i.garmentTypeName}`}</span>
                      <Icon name="print" size={16} className="text-charcoal-400" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>

      {dialog?.kind === "edit" && <EditOrderDialog order={order} onClose={close} />}
      {dialog?.kind === "confirm" && <ConfirmOrderDialog order={order} canPay={canPay} onClose={close} />}
      {dialog?.kind === "payment" && <PaymentDialog order={order} onClose={close} />}
      {dialog?.kind === "addGarment" && <GarmentDialog order={order} canRecord={canRecord} onClose={close} />}
      {dialog?.kind === "editGarment" && <GarmentDialog order={order} item={dialog.item} canRecord={canRecord} onClose={close} />}
      {dialog?.kind === "measurements" && <MeasurementsDialog order={order} item={dialog.item} canRecord={canRecord} onClose={close} />}
      {dialog?.kind === "status" && <StatusDialog order={order} item={dialog.item} target={dialog.target} onClose={close} />}
      {dialog?.kind === "cancel" && (
        <ReasonDialog
          title="Cancel order?"
          message="The order and its garments stop. You can reopen it later if needed."
          confirmLabel="Cancel order"
          loading={cancelling}
          onClose={close}
          onConfirm={(reason) => run(() => cancelOrder({ ...ref, body: { reason, rowVersion: order.rowVersion } }).unwrap(), "Order cancelled.")}
        />
      )}
      {dialog?.kind === "cancelGarment" && (
        <ReasonDialog
          title={`Cancel ${dialog.item.garmentCode}?`}
          message="The garment stops and is removed from the order total. Its history is kept."
          confirmLabel="Cancel garment"
          loading={cancellingItem}
          onClose={close}
          onConfirm={(reason) =>
            run(() => cancelItem({ ...ref, itemId: dialog.item.id, body: { reason, rowVersion: dialog.item.rowVersion } }).unwrap(), "Garment cancelled.")
          }
        />
      )}
      <ConfirmDialog
        open={dialog?.kind === "removeGarment"}
        title="Remove garment from draft?"
        message="The garment, its measurements and its reference files are removed from this draft."
        confirmLabel="Remove"
        danger
        loading={removing}
        onClose={close}
        onConfirm={() => dialog?.kind === "removeGarment" && run(() => removeItem({ ...ref, itemId: dialog.item.id }).unwrap(), "Garment removed.")}
      />
      <ConfirmDialog
        open={dialog?.kind === "reopen"}
        title="Reopen order?"
        message={order.confirmedAt ? "The order returns to production with its garments as they were." : "The order returns to draft."}
        confirmLabel="Reopen order"
        loading={reopening}
        onClose={close}
        onConfirm={() => run(() => reopenOrder({ ...ref, body: { reason: reopenReason.trim() || undefined, rowVersion: order.rowVersion } }).unwrap(), "Order reopened.")}
      >
        <TextAreaField label="Reason (optional)" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} maxLength={500} />
      </ConfirmDialog>
    </>
  );
}

export default function OrderPage() {
  return <OrderView />;
}
