"use client";

import { useState } from "react";
import {
  useAddOrderItemMutation,
  useChangeItemStatusMutation,
  useConfirmOrderMutation,
  useGarmentTypesQuery,
  useRecordPaymentMutation,
  useReplaceItemMeasurementsMutation,
  useUpdateOrderItemMutation,
  useUpdateOrderMutation,
} from "@/lib/api";
import { errorMessage, fieldErrors, isConflict, problemList, toProblem } from "@/lib/errors";
import { formatMoney, todayIso } from "@/lib/format";
import type { ItemStatus, Order, OrderChannel, OrderItem, OrderPriority, PaymentMethod } from "@/lib/types";
import { ITEM_STATUS_LABELS, ORDER_CHANNEL_LABELS, PAYMENT_METHOD_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SegmentedControl, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { cleanDesign, DesignFields } from "./DesignFields";
import { EMPTY_CHOICE, MeasurementChooser, toMeasurementInput, validateChoice, type MeasurementChoice } from "./MeasurementChooser";

const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const METHODS: PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];

function ErrorBlock({ error }: { error?: { message: string; list: string[] } }) {
  if (!error) return null;
  return (
    <Alert tone="danger">
      <p>{error.message}</p>
      {error.list.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {error.list.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ul>
      )}
    </Alert>
  );
}

function describeError(err: unknown) {
  return { message: errorMessage(err), list: problemList(err) };
}

export function EditOrderDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    channel: order.channel,
    priority: order.priority,
    orderDate: order.orderDate,
    promisedDate: order.promisedDate ?? "",
    notes: order.notes ?? "",
    discount: order.discountAmount ? String(order.discountAmount) : "",
  });
  const [baseVersion] = useState(order.rowVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; list: string[] }>();
  const [update, { isLoading }] = useUpdateOrderMutation();
  const draft = order.status === "DRAFT";

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!draft && !form.promisedDate) e.promisedDate = "Set the promised delivery date.";
    if (form.promisedDate && form.promisedDate < form.orderDate) e.promisedDate = "Delivery date cannot be earlier than the order date.";
    if (form.orderDate > todayIso()) e.orderDate = "The order date can't be in the future.";
    if (form.discount.trim() && !MONEY_RE.test(form.discount.trim())) e.discount = "Enter an amount with at most 2 decimals.";
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await update({
        id: order.id,
        customerId: order.customer.id,
        body: {
          channel: form.channel,
          priority: form.priority,
          orderDate: form.orderDate,
          promisedDate: form.promisedDate || undefined,
          notes: form.notes.trim() || undefined,
          discountAmount: form.discount.trim() ? Number(form.discount) : 0,
          rowVersion: baseVersion,
        },
      }).unwrap();
      toast.success("Order details saved.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      if (toProblem(err).code === "DISCOUNT_EXCEEDS_SUBTOTAL" || toProblem(err).code === "TOTAL_BELOW_PAID") fe.discount = errorMessage(err);
      setErrors(fe);
      setError(Object.keys(fe).length ? undefined : describeError(err));
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title="Edit order details"
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBlock error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="mb-1.5 text-sm font-medium text-charcoal-700">Channel</p>
            <SegmentedControl
              label="Channel"
              value={form.channel}
              onChange={(channel) => setForm({ ...form, channel })}
              options={(Object.keys(ORDER_CHANNEL_LABELS) as OrderChannel[]).map((c) => ({ value: c, label: ORDER_CHANNEL_LABELS[c] }))}
            />
          </div>
          <SelectField label="Priority" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as OrderPriority })}>
            {(Object.keys(PRIORITY_LABELS) as OrderPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Order date"
            type="date"
            value={form.orderDate}
            max={todayIso()}
            disabled={!draft}
            hint={draft ? undefined : "Fixed once the order is confirmed."}
            onChange={(e) => setForm({ ...form, orderDate: e.target.value })}
            error={errors.orderDate}
            required
          />
          <TextField
            label="Promised delivery date"
            type="date"
            value={form.promisedDate}
            min={form.orderDate}
            onChange={(e) => setForm({ ...form, promisedDate: e.target.value })}
            error={errors.promisedDate}
            required={!draft}
          />
          <TextField label="Discount (₹)" inputMode="decimal" value={form.discount} onChange={(e) => setForm({ ...form, discount: e.target.value })} error={errors.discount} maxLength={13} />
        </div>
        <TextAreaField label="Order notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} rows={3} />
      </div>
    </Dialog>
  );
}

export function ConfirmOrderDialog({ order, canPay, onClose }: { order: Order; canPay: boolean; onClose: () => void }) {
  const toast = useToast();
  const [advance, setAdvance] = useState({ amount: "", method: "CASH" as PaymentMethod, reference: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; list: string[] }>();
  const [confirm, { isLoading }] = useConfirmOrderMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (advance.amount.trim()) {
      if (!MONEY_RE.test(advance.amount.trim()) || Number(advance.amount) <= 0) e.amount = "Enter a valid amount.";
      else if (Number(advance.amount) > order.totalAmount) e.amount = "The advance can't be more than the order total.";
    }
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await confirm({
        id: order.id,
        customerId: order.customer.id,
        body: {
          rowVersion: order.rowVersion,
          advancePayment: advance.amount.trim() ? { amount: Number(advance.amount), method: advance.method, reference: advance.reference.trim() || undefined } : undefined,
        },
      }).unwrap();
      toast.success(`Order ${order.orderNumber} confirmed.`);
      onClose();
    } catch (err) {
      setError(describeError(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Confirm order"
      description="Confirming locks the order date and sends every garment to production as Received."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" icon="check" loading={isLoading}>
            Confirm order
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBlock error={error} />
        <p className="text-sm text-charcoal-600">{`Order total: ${formatMoney(order.totalAmount)}`}</p>
        {canPay && order.totalAmount > 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Advance received (₹)" inputMode="decimal" value={advance.amount} onChange={(e) => setAdvance({ ...advance, amount: e.target.value })} error={errors.amount} maxLength={13} hint="Optional." />
            <SelectField label="Method" value={advance.method} onChange={(e) => setAdvance({ ...advance, method: e.target.value as PaymentMethod })}>
              {METHODS.map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </SelectField>
            <TextField label="Reference" value={advance.reference} onChange={(e) => setAdvance({ ...advance, reference: e.target.value })} maxLength={80} className="sm:col-span-2" />
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function PaymentDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ amount: order.balanceDue.toFixed(2), method: "CASH" as PaymentMethod, reference: "", notes: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; list: string[] }>();
  const [record, { isLoading }] = useRecordPaymentMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!MONEY_RE.test(form.amount.trim()) || Number(form.amount) <= 0) e.amount = "Enter a valid amount.";
    else if (Number(form.amount) > order.balanceDue) e.amount = `The amount is more than the balance due (${formatMoney(order.balanceDue)}).`;
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await record({
        id: order.id,
        customerId: order.customer.id,
        body: { amount: Number(form.amount), method: form.method, reference: form.reference.trim() || undefined, notes: form.notes.trim() || undefined },
      }).unwrap();
      toast.success("Payment recorded.");
      onClose();
    } catch (err) {
      setError(describeError(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Record payment"
      description={`Balance due: ${formatMoney(order.balanceDue)}`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Record payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBlock error={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="payment-amount" label="Amount (₹)" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} error={errors.amount} maxLength={13} required />
          <SelectField id="payment-method" label="Method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value as PaymentMethod })}>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {PAYMENT_METHOD_LABELS[m]}
              </option>
            ))}
          </SelectField>
        </div>
        <TextField label="Reference" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} maxLength={80} hint="UPI or card transaction reference (optional)." />
        <TextAreaField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} rows={2} />
        <p className="text-xs text-charcoal-400">{"Payments can't be edited or deleted once recorded. Refunds are handled with billing."}</p>
      </div>
    </Dialog>
  );
}

/** Asks for a mandatory reason, used for cancellations. */
export function ReasonDialog({
  title,
  message,
  confirmLabel,
  loading,
  onConfirm,
  onClose,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  loading: boolean;
  onConfirm: (reason: string) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  return (
    <ConfirmDialog
      open
      title={title}
      message={message}
      confirmLabel={confirmLabel}
      danger
      loading={loading}
      onClose={onClose}
      onConfirm={() => {
        if (!reason.trim()) {
          setError("Enter a reason.");
          return;
        }
        onConfirm(reason.trim());
      }}
    >
      <TextAreaField id="cancel-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} error={error} required />
    </ConfirmDialog>
  );
}

/** Adds a garment to an existing order, or edits a garment's quantity, price, due date and design. */
export function GarmentDialog({ order, item, canRecord, onClose }: { order: Order; item?: OrderItem; canRecord: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data: garmentTypes } = useGarmentTypesQuery(undefined, { skip: !!item });
  const confirmed = order.status !== "DRAFT";
  const [form, setForm] = useState({
    garmentTypeId: item?.garmentTypeId ?? ("" as number | ""),
    quantity: String(item?.quantity ?? 1),
    unitPrice: item?.unitPrice != null ? String(item.unitPrice) : "",
    dueDate: item?.dueDate ?? "",
    design: item?.design ?? {},
    measurementsNotRequired: item?.measurementsNotRequired ?? false,
  });
  const [measurement, setMeasurement] = useState<MeasurementChoice>(EMPTY_CHOICE);
  const [baseVersion] = useState(item?.rowVersion ?? 0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; list: string[] }>();
  const [add, { isLoading: adding }] = useAddOrderItemMutation();
  const [update, { isLoading: updating }] = useUpdateOrderItemMutation();
  const garmentName = item?.garmentTypeName ?? garmentTypes?.find((g) => g.id === form.garmentTypeId)?.name ?? "Garment";

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!item && !form.garmentTypeId) e.garmentTypeId = "Choose the garment type.";
    if (!/^\d+$/.test(form.quantity) || Number(form.quantity) < 1 || Number(form.quantity) > 99) e.quantity = "Enter a quantity from 1 to 99.";
    if (form.unitPrice.trim() && !MONEY_RE.test(form.unitPrice.trim())) e.unitPrice = "Enter an amount with at most 2 decimals.";
    if (confirmed && !form.unitPrice.trim()) e.unitPrice = "Enter the price.";
    if (form.dueDate && form.dueDate < order.orderDate) e.dueDate = "Due date cannot be earlier than the order date.";
    if (form.dueDate && order.promisedDate && form.dueDate > order.promisedDate) e.dueDate = "Due date cannot be after the order's delivery date.";
    if (!item && form.garmentTypeId) Object.assign(e, Object.fromEntries(Object.entries(validateChoice(measurement, confirmed)).map(([k, v]) => [`m.${k}`, v])));
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    const common = {
      quantity: Number(form.quantity),
      unitPrice: form.unitPrice.trim() ? Number(form.unitPrice) : undefined,
      dueDate: form.dueDate || undefined,
      design: cleanDesign(form.design),
    };
    try {
      if (item) {
        await update({
          id: order.id,
          customerId: order.customer.id,
          itemId: item.id,
          body: { ...common, measurementsNotRequired: form.measurementsNotRequired, rowVersion: baseVersion },
        }).unwrap();
        toast.success("Garment updated.");
      } else {
        await add({ id: order.id, customerId: order.customer.id, body: { ...common, garmentTypeId: Number(form.garmentTypeId), ...toMeasurementInput(measurement) } }).unwrap();
        toast.success("Garment added.");
      }
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k.startsWith("measurement.") ? `m.${k.slice(12)}` : k, v])));
      setError(describeError(err));
      if (isConflict(err)) setError({ message: errorMessage(err), list: [] });
    }
  };

  const measurementErrors = Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith("m.")).map(([k, v]) => [k.slice(2), v]));

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={item ? `Edit ${item.garmentCode}` : "Add garment"}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={adding || updating}>
            {item ? "Save changes" : "Add garment"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <ErrorBlock error={error} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {item ? (
            <TextField label="Garment type" value={item.garmentTypeName} disabled />
          ) : (
            <SelectField
              id="garment-type"
              label="Garment type"
              value={form.garmentTypeId}
              onChange={(e) => {
                setForm({ ...form, garmentTypeId: Number(e.target.value) || "" });
                setMeasurement(EMPTY_CHOICE);
              }}
              error={errors.garmentTypeId}
              required
            >
              <option value="">Select…</option>
              {garmentTypes?.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </SelectField>
          )}
          <TextField id="garment-quantity" label="Quantity" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} error={errors.quantity} maxLength={2} required />
          <TextField id="garment-price" label="Unit price (₹)" inputMode="decimal" value={form.unitPrice} onChange={(e) => setForm({ ...form, unitPrice: e.target.value })} error={errors.unitPrice} maxLength={13} required={confirmed} />
          <TextField
            id="garment-due"
            label="Due date"
            type="date"
            value={form.dueDate}
            min={order.orderDate}
            max={order.promisedDate}
            onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
            error={errors.dueDate}
            hint={confirmed ? undefined : "Blank uses the delivery date."}
          />
        </div>
        <DesignFields idPrefix="garment-design" value={form.design} onChange={(design) => setForm({ ...form, design })} />
        {item && item.measurementsEditable && !item.measurement && (
          <CheckboxField
            label="Measurements not required"
            description="For example when the garment is made from a sample."
            checked={form.measurementsNotRequired}
            onChange={(e) => setForm({ ...form, measurementsNotRequired: e.target.checked })}
          />
        )}
        {!item && form.garmentTypeId && (
          <div className="border-t border-champagne-100 pt-4">
            <p className="mb-3 text-sm font-medium text-charcoal-700">Measurements</p>
            <MeasurementChooser
              customerId={order.customer.id}
              garmentTypeId={form.garmentTypeId}
              garmentName={garmentName}
              value={measurement}
              onChange={setMeasurement}
              errors={measurementErrors}
              canRecord={canRecord}
              idPrefix="garment-m"
            />
          </div>
        )}
      </div>
    </Dialog>
  );
}

/** Replaces a garment's measurement snapshot (allowed until cutting starts). */
export function MeasurementsDialog({ order, item, canRecord, onClose }: { order: Order; item: OrderItem; canRecord: boolean; onClose: () => void }) {
  const toast = useToast();
  const current = item.measurement;
  const [choice, setChoice] = useState<MeasurementChoice>(
    current?.source === "PROFILE_VERSION" ? { ...EMPTY_CHOICE, mode: "PROFILE", profileId: current.profileId, versionNo: current.versionNo } : EMPTY_CHOICE,
  );
  const [baseVersion] = useState(item.rowVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ message: string; list: string[] }>();
  const [replace, { isLoading }] = useReplaceItemMeasurementsMutation();
  const [update, { isLoading: updating }] = useUpdateOrderItemMutation();

  const submit = async () => {
    const e = validateChoice(choice, true);
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      if (choice.mode === "NONE") {
        await update({
          id: order.id,
          customerId: order.customer.id,
          itemId: item.id,
          body: { quantity: item.quantity, unitPrice: item.unitPrice, dueDate: item.dueDate, design: item.design, measurementsNotRequired: true, rowVersion: baseVersion },
        }).unwrap();
      } else {
        const { measurement } = toMeasurementInput(choice);
        await replace({ id: order.id, customerId: order.customer.id, itemId: item.id, body: { measurement: measurement!, rowVersion: baseVersion } }).unwrap();
      }
      toast.success("Measurements saved for this garment.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(Object.fromEntries(Object.entries(fe).map(([k, v]) => [k.replace(/^measurement\./, ""), v])));
      setError(describeError(err));
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={`Measurements for ${item.garmentCode}`}
      description={
        order.status === "DRAFT"
          ? "The new measurements replace the current ones on this draft."
          : "A new snapshot is saved; the previous one stays in the garment's history."
      }
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading || updating}>
            Save measurements
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ErrorBlock error={error} />
        <MeasurementChooser
          customerId={order.customer.id}
          garmentTypeId={item.garmentTypeId}
          garmentName={item.garmentTypeName}
          value={choice}
          onChange={setChoice}
          errors={errors}
          canRecord={canRecord}
          idPrefix="replace-m"
        />
      </div>
    </Dialog>
  );
}

/** Moves a garment to its next production status, with an optional note (required for alterations). */
export function StatusDialog({ order, item, target, onClose }: { order: Order; item: OrderItem; target: ItemStatus; onClose: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const [error, setError] = useState<string>();
  const [change, { isLoading }] = useChangeItemStatusMutation();
  const [baseVersion] = useState(item.rowVersion);

  const submit = async () => {
    if (target === "ALTERATION" && !note.trim()) {
      setNoteError("Describe the alteration needed.");
      return;
    }
    try {
      await change({ id: order.id, customerId: order.customer.id, itemId: item.id, body: { status: target, note: note.trim() || undefined, rowVersion: baseVersion } }).unwrap();
      toast.success(`${item.garmentCode} is now ${ITEM_STATUS_LABELS[target].toLowerCase()}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <ConfirmDialog
      open
      title={`${ITEM_STATUS_LABELS[item.status]} → ${ITEM_STATUS_LABELS[target]}`}
      message={`${item.garmentCode} · ${item.garmentTypeName}`}
      confirmLabel="Update status"
      loading={isLoading}
      onConfirm={submit}
      onClose={onClose}
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        {target === "DELIVERED" && order.balanceDue > 0 && (
          <Alert tone="warning">{`A balance of ${formatMoney(order.balanceDue)} is still due on this order.`}</Alert>
        )}
        <TextAreaField
          id="status-note"
          label={target === "ALTERATION" ? "Alteration needed" : target === "TRIAL" ? "Trial notes" : "Note"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          error={noteError}
          required={target === "ALTERATION"}
        />
      </div>
    </ConfirmDialog>
  );
}
