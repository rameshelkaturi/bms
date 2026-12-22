"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import {
  useCreateOrderMutation,
  useCustomerQuery,
  useCustomersQuery,
  useGarmentTypesQuery,
  useProfileQuery,
  useUploadAttachmentMutation,
} from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, problemList } from "@/lib/errors";
import { formatDate, formatFileSize, formatMobile, formatMoney, todayIso } from "@/lib/format";
import type { CreateOrderInput, Design, OrderChannel, OrderPriority, PaymentMethod } from "@/lib/types";
import { DESIGN_FIELD_LABELS, ORDER_CHANNEL_LABELS, PAYMENT_METHOD_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { Alert, Badge, Card, EmptyState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { SegmentedControl, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { cleanDesign, DesignFields } from "@/components/orders/DesignFields";
import { EMPTY_CHOICE, MeasurementChooser, toMeasurementInput, validateChoice, type MeasurementChoice } from "@/components/orders/MeasurementChooser";
import { ACCEPTED_FILES, validateFile } from "@/components/orders/files";

const STEPS = ["Customer", "Garments & design", "Measurements", "Schedule", "Pricing & payment", "Review"] as const;
const MONEY_RE = /^\d{1,10}(\.\d{1,2})?$/;
const METHODS: PaymentMethod[] = ["CASH", "UPI", "CARD", "BANK_TRANSFER"];

interface GarmentDraft {
  key: number;
  garmentTypeId: number | "";
  quantity: string;
  unitPrice: string;
  dueDate: string;
  design: Design;
  measurement: MeasurementChoice;
  files: File[];
}

let nextKey = 1;
function newGarment(garmentTypeId: number | "" = "", measurement: MeasurementChoice = EMPTY_CHOICE): GarmentDraft {
  return { key: nextKey++, garmentTypeId, quantity: "1", unitPrice: "", dueDate: "", design: {}, measurement, files: [] };
}

function Stepper({ step, onSelect, maxReached }: { step: number; onSelect: (s: number) => void; maxReached: number }) {
  return (
    <nav aria-label="Order steps" className="mb-6">
      <p className="mb-2 text-sm text-charcoal-500 sm:hidden">{`Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}</p>
      <ol className="hidden gap-2 sm:flex">
        {STEPS.map((label, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <li key={label} className="flex-1">
              <button
                type="button"
                disabled={i > maxReached}
                onClick={() => onSelect(i)}
                aria-current={current ? "step" : undefined}
                className={`w-full border-t-4 pt-2 text-left text-xs font-medium transition-colors disabled:cursor-not-allowed ${
                  current ? "border-brand text-charcoal-900" : done ? "border-wine-300 text-charcoal-600 hover:text-charcoal-900" : "border-champagne-200 text-charcoal-400"
                }`}
              >
                <span className="block text-[11px] uppercase tracking-wide">{`Step ${i + 1}`}</span>
                {label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function CustomerPicker({ onPick }: { onPick: (id: number) => void }) {
  const [q, setQ] = useState("");
  const term = q.trim();
  const { data, isFetching } = useCustomersQuery({ q: term || undefined, status: "ACTIVE", size: 8, sort: term ? "fullName" : "createdAt,desc" });
  return (
    <div className="space-y-4">
      <div className="relative">
        <label htmlFor="order-customer-search" className="sr-only">
          Search customers
        </label>
        <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
        <input
          id="order-customer-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name, mobile or customer code"
          className="h-10 w-full rounded-lg border border-charcoal-200 bg-white pl-10 pr-3 text-sm placeholder:text-charcoal-300 focus:border-wine-400 focus:outline-none focus:ring-2 focus:ring-wine-200"
        />
      </div>
      <ul className={`divide-y divide-champagne-100 rounded-lg border border-champagne-200 bg-white ${isFetching ? "opacity-60" : ""}`}>
        {(data?.items ?? []).map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block truncate font-medium text-charcoal-800">{c.fullName}</span>
              <span className="block text-xs text-charcoal-400">
                {c.customerCode} · {formatMobile(c.mobile)}
              </span>
            </span>
            <Button size="sm" variant="secondary" onClick={() => onPick(c.id)}>
              Select
            </Button>
          </li>
        ))}
        {data && data.items.length === 0 && <li className="px-4 py-6 text-center text-sm text-charcoal-500">No active customers match your search.</li>}
      </ul>
    </div>
  );
}

function NewOrderView() {
  const router = useRouter();
  const search = useSearchParams();
  const toast = useToast();
  const canManage = useCan("ORDER_MANAGE");
  const canPay = useCan("PAYMENT_MANAGE");
  const canMeasure = useCan("MEASUREMENT_VIEW");
  const canRecord = useCan("MEASUREMENT_MANAGE");
  const canManageCustomers = useCan("CUSTOMER_MANAGE");

  const presetProfileId = Number(search.get("profileId")) || undefined;
  const [customerId, setCustomerId] = useState<number | undefined>(Number(search.get("customerId")) || undefined);
  const { data: customer, isFetching: customerLoading } = useCustomerQuery(customerId ?? 0, { skip: !customerId || !canManage });
  const { data: preset } = useProfileQuery(presetProfileId ?? 0, { skip: !presetProfileId || !canMeasure || !canManage });
  const { data: garmentTypes } = useGarmentTypesQuery(undefined, { skip: !canManage });

  const [step, setStep] = useState(0);
  const [maxReached, setMaxReached] = useState(0);
  const [garments, setGarments] = useState<GarmentDraft[]>(() => [newGarment()]);
  const [seeded, setSeeded] = useState(false);
  const [channel, setChannel] = useState<OrderChannel>("WALK_IN");
  const [priority, setPriority] = useState<OrderPriority>("NORMAL");
  const [orderDate, setOrderDate] = useState(todayIso());
  const [promisedDate, setPromisedDate] = useState("");
  const [notes, setNotes] = useState("");
  const [discount, setDiscount] = useState("");
  const [advance, setAdvance] = useState({ amount: "", method: "CASH" as PaymentMethod, reference: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<{ message: string; list: string[] }>();
  const [saving, setSaving] = useState<"draft" | "confirm">();
  const [createOrder] = useCreateOrderMutation();
  const [upload] = useUploadAttachmentMutation();

  // "Use in order" from a measurement profile pre-selects the customer, garment and saved measurements.
  if (preset && !seeded) {
    setSeeded(true);
    setCustomerId(preset.profile.customerId);
    setGarments([newGarment(preset.profile.garmentTypeId, { ...EMPTY_CHOICE, mode: "PROFILE", profileId: preset.profile.id })]);
    setStep(1);
    setMaxReached(1);
  }

  const typeName = (id: number | "") => garmentTypes?.find((g) => g.id === id)?.name ?? "Garment";
  const updateGarment = (key: number, change: Partial<GarmentDraft>) => setGarments((list) => list.map((g) => (g.key === key ? { ...g, ...change } : g)));

  const lineTotal = (g: GarmentDraft) => (MONEY_RE.test(g.unitPrice) && /^\d+$/.test(g.quantity) ? Number(g.unitPrice) * Number(g.quantity) : 0);
  const subtotal = garments.reduce((sum, g) => sum + lineTotal(g), 0);
  const discountValue = MONEY_RE.test(discount) ? Number(discount) : 0;
  const total = Math.max(subtotal - discountValue, 0);

  const prefixed = (prefix: string, map: Record<string, string>) => Object.fromEntries(Object.entries(map).map(([k, v]) => [`${prefix}${k}`, v]));
  const subErrors = (prefix: string) =>
    Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k.slice(prefix.length), v]));

  /** Errors for one step; `strict` applies the rules required for confirmation. */
  const validateStep = (s: number, strict: boolean): Record<string, string> => {
    const e: Record<string, string> = {};
    if (s === 0) {
      if (!customerId) e.customer = "Choose a customer.";
      else if (customer && !customer.active) e.customer = "This customer is inactive. Reactivate them before creating an order.";
    }
    if (s === 1) {
      if (!garments.length) e.garments = "Add at least one garment.";
      garments.forEach((g, i) => {
        if (!g.garmentTypeId) e[`g${i}.type`] = "Choose the garment type.";
        if (!/^\d+$/.test(g.quantity) || Number(g.quantity) < 1 || Number(g.quantity) > 99) e[`g${i}.quantity`] = "Enter a quantity from 1 to 99.";
        g.files.forEach((f) => {
          const problem = validateFile(f);
          if (problem) e[`g${i}.files`] = problem;
        });
      });
    }
    if (s === 2 && canMeasure) {
      garments.forEach((g, i) => Object.assign(e, prefixed(`g${i}.m.`, validateChoice(g.measurement, strict))));
    }
    if (s === 3) {
      if (!orderDate) e.orderDate = "This field is required.";
      else if (orderDate > todayIso()) e.orderDate = "The order date can't be in the future.";
      if (strict && !promisedDate) e.promisedDate = "Set the promised delivery date.";
      if (promisedDate && orderDate && promisedDate < orderDate) e.promisedDate = "Delivery date cannot be earlier than the order date.";
      garments.forEach((g, i) => {
        if (!g.dueDate) return;
        if (orderDate && g.dueDate < orderDate) e[`g${i}.due`] = "Due date cannot be earlier than the order date.";
        else if (promisedDate && g.dueDate > promisedDate) e[`g${i}.due`] = "Due date cannot be after the delivery date.";
      });
    }
    if (s === 4) {
      garments.forEach((g, i) => {
        if (!g.unitPrice.trim()) {
          if (strict) e[`g${i}.price`] = "Enter the price.";
        } else if (!MONEY_RE.test(g.unitPrice.trim())) e[`g${i}.price`] = "Enter an amount with at most 2 decimals.";
      });
      if (discount.trim() && !MONEY_RE.test(discount.trim())) e.discount = "Enter an amount with at most 2 decimals.";
      else if (discountValue > subtotal) e.discount = "The discount can't be more than the garments total.";
      if (advance.amount.trim()) {
        if (!MONEY_RE.test(advance.amount.trim()) || Number(advance.amount) <= 0) e.advance = "Enter a valid amount.";
        else if (Number(advance.amount) > total) e.advance = "The advance can't be more than the order total.";
      }
    }
    return e;
  };

  const goTo = (s: number) => {
    setStep(s);
    setMaxReached((m) => Math.max(m, s));
    window.scrollTo({ top: 0 });
  };

  const next = () => {
    const e = validateStep(step, true);
    setErrors(e);
    if (Object.keys(e).length) return;
    goTo(step + 1);
  };

  const buildPayload = (confirm: boolean): CreateOrderInput => ({
    customerId: customerId!,
    channel,
    priority,
    orderDate,
    promisedDate: promisedDate || undefined,
    notes: notes.trim() || undefined,
    discountAmount: discountValue || undefined,
    items: garments.map((g) => ({
      garmentTypeId: Number(g.garmentTypeId),
      quantity: Number(g.quantity),
      unitPrice: g.unitPrice.trim() ? Number(g.unitPrice) : undefined,
      dueDate: g.dueDate || undefined,
      design: cleanDesign(g.design),
      ...toMeasurementInput(g.measurement),
    })),
    confirm,
    advancePayment: confirm && advance.amount.trim() ? { amount: Number(advance.amount), method: advance.method, reference: advance.reference.trim() || undefined } : undefined,
  });

  const submit = async (confirm: boolean) => {
    setServerError(undefined);
    const steps = confirm ? [0, 1, 2, 3, 4] : [0, 1];
    for (const s of steps) {
      const e = validateStep(s, confirm);
      if (Object.keys(e).length) {
        setErrors(e);
        goTo(s);
        return;
      }
    }
    if (!confirm) {
      // Drafts accept incomplete data but still reject malformed entries.
      const e = { ...validateStep(2, false), ...validateStep(3, false), ...validateStep(4, false) };
      if (Object.keys(e).length) {
        setErrors(e);
        setServerError({ message: "Some entries need correcting before the draft can be saved.", list: Object.values(e) });
        return;
      }
    }
    setErrors({});
    setSaving(confirm ? "confirm" : "draft");
    try {
      const created = await createOrder(buildPayload(confirm)).unwrap();
      let failed = 0;
      for (let i = 0; i < garments.length; i++) {
        const itemId = created.items[i]?.id;
        for (const file of garments[i]!.files) {
          await upload({ id: created.id, customerId: created.customer.id, file, itemId })
            .unwrap()
            .catch(() => failed++);
        }
      }
      toast.success(confirm ? `Order ${created.orderNumber} confirmed.` : `Draft ${created.orderNumber} saved.`);
      if (failed) toast.error(`${failed} reference file(s) could not be uploaded. Add them from the order page.`);
      router.push(`/orders/${created.id}`);
    } catch (err) {
      setServerError({ message: errorMessage(err), list: problemList(err) });
      setSaving(undefined);
    }
  };

  const reviewRows = useMemo(
    () =>
      garments.map((g) => ({
        g,
        design: Object.entries(cleanDesign(g.design) ?? {})
          .map(([k, v]) => `${DESIGN_FIELD_LABELS[k as keyof Design]}: ${v}`)
          .join(" · "),
      })),
    [garments],
  );

  if (!canManage) {
    return (
      <>
        <PageHeader title="New order" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const canSaveDraft = !!customerId && garments.some((g) => g.garmentTypeId);
  const measurementText = (m: MeasurementChoice) =>
    m.mode === "PROFILE" ? `Saved profile${m.versionNo ? ` (V${m.versionNo})` : " (latest version)"}` : m.mode === "ORDER_ONLY" ? "Order-only values" : m.mode === "NONE" ? "Not required" : "Not chosen yet";

  return (
    <>
      <PageHeader crumbs={[{ label: "Orders", href: "/orders" }, { label: "New order" }]} title="New order" description="Book an order with one or more garments." />
      <Stepper step={step} onSelect={goTo} maxReached={maxReached} />
      {serverError && (
        <div className="mb-5">
          <Alert tone="danger">
            <p>{serverError.message}</p>
            {serverError.list.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {serverError.list.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            )}
          </Alert>
        </div>
      )}

      {step === 0 && (
        <Card title="Customer">
          <div className="space-y-4 p-5">
            {errors.customer && <Alert tone="danger">{errors.customer}</Alert>}
            {customerId && (customer || customerLoading) ? (
              customer ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-champagne-200 bg-white p-4">
                  <div>
                    <p className="font-display text-lg text-charcoal-900">{customer.fullName}</p>
                    <p className="text-sm text-charcoal-500">
                      <span className="font-mono">{customer.customerCode}</span> · {formatMobile(customer.mobile)}
                    </p>
                    {!customer.active && <Badge tone="danger">Inactive</Badge>}
                  </div>
                  <Button variant="secondary" onClick={() => setCustomerId(undefined)}>
                    Change customer
                  </Button>
                </div>
              ) : (
                <LoadingState />
              )
            ) : (
              <>
                <CustomerPicker
                  onPick={(id) => {
                    setCustomerId(id);
                    // Saved measurements belong to one customer, so choices made for another customer are cleared.
                    setGarments((list) => list.map((g) => ({ ...g, measurement: EMPTY_CHOICE })));
                  }}
                />
                {canManageCustomers && (
                  <p className="text-sm text-charcoal-500">
                    New customer?{" "}
                    <Link href="/customers/new" className="font-medium text-wine-700 hover:underline">
                      Register them first
                    </Link>
                    .
                  </p>
                )}
              </>
            )}
          </div>
        </Card>
      )}

      {step === 1 && (
        <div className="space-y-5">
          {errors.garments && <Alert tone="danger">{errors.garments}</Alert>}
          {garments.map((g, i) => (
            <Card
              key={g.key}
              title={`Garment ${i + 1}${g.garmentTypeId ? ` · ${typeName(g.garmentTypeId)}` : ""}`}
              actions={
                garments.length > 1 && (
                  <Button size="sm" variant="ghost" icon="trash" onClick={() => setGarments((list) => list.filter((x) => x.key !== g.key))}>
                    Remove
                  </Button>
                )
              }
            >
              <div className="space-y-5 p-5">
                <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
                  <SelectField
                    id={`g${i}-type`}
                    label="Garment type"
                    value={g.garmentTypeId}
                    onChange={(e) => updateGarment(g.key, { garmentTypeId: Number(e.target.value) || "", measurement: EMPTY_CHOICE })}
                    error={errors[`g${i}.type`]}
                    required
                  >
                    <option value="">Select…</option>
                    {garmentTypes?.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </SelectField>
                  <TextField
                    id={`g${i}-quantity`}
                    label="Quantity"
                    inputMode="numeric"
                    value={g.quantity}
                    onChange={(e) => updateGarment(g.key, { quantity: e.target.value })}
                    error={errors[`g${i}.quantity`]}
                    maxLength={2}
                    required
                  />
                </div>
                <DesignFields idPrefix={`g${i}-design`} value={g.design} onChange={(design) => updateGarment(g.key, { design })} />
                <div>
                  <label htmlFor={`g${i}-files`} className="mb-1.5 block text-sm font-medium text-charcoal-700">
                    Reference images
                  </label>
                  <input
                    id={`g${i}-files`}
                    type="file"
                    multiple
                    accept={ACCEPTED_FILES}
                    onChange={(e) => {
                      const picked = Array.from(e.target.files ?? []);
                      updateGarment(g.key, { files: [...g.files, ...picked] });
                      e.target.value = "";
                    }}
                    className="block text-sm text-charcoal-600 file:mr-3 file:rounded-full file:border file:border-charcoal-200 file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-champagne-50"
                  />
                  <p className="mt-1 text-xs text-charcoal-400">JPG, PNG, WebP or PDF, up to 10 MB each. Uploaded when the order is saved.</p>
                  {errors[`g${i}.files`] && <p className="mt-1 text-xs text-danger-600">{errors[`g${i}.files`]}</p>}
                  {g.files.length > 0 && (
                    <ul className="mt-2 space-y-1 text-sm">
                      {g.files.map((f, fi) => (
                        <li key={`${f.name}-${fi}`} className="flex items-center gap-2">
                          <Icon name="paperclip" size={14} className="text-charcoal-400" />
                          <span className="truncate">{f.name}</span>
                          <span className="text-xs text-charcoal-400">{formatFileSize(f.size)}</span>
                          <button type="button" className="text-xs text-danger-600 hover:underline" onClick={() => updateGarment(g.key, { files: g.files.filter((_, x) => x !== fi) })}>
                            Remove
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </Card>
          ))}
          <Button variant="secondary" icon="plus" onClick={() => setGarments((list) => [...list, newGarment()])} disabled={garments.length >= 30}>
            Add another garment
          </Button>
        </div>
      )}

      {step === 2 && customerId && (
        <div className="space-y-5">
          {!canMeasure && <Alert tone="info">{"You can't view saved measurements. Save the order as a draft and ask a designer to add measurements."}</Alert>}
          {canMeasure &&
            garments.map((g, i) =>
              g.garmentTypeId ? (
                <Card key={g.key} title={`Garment ${i + 1} · ${typeName(g.garmentTypeId)}`}>
                  <div className="p-5">
                    <MeasurementChooser
                      customerId={customerId}
                      garmentTypeId={g.garmentTypeId}
                      garmentName={typeName(g.garmentTypeId)}
                      value={g.measurement}
                      onChange={(measurement) => updateGarment(g.key, { measurement })}
                      errors={subErrors(`g${i}.m.`)}
                      canRecord={canRecord && !!customer?.active}
                      idPrefix={`g${i}-m`}
                    />
                  </div>
                </Card>
              ) : null,
            )}
        </div>
      )}

      {step === 3 && (
        <Card title="Schedule">
          <div className="space-y-5 p-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="mb-1.5 text-sm font-medium text-charcoal-700">Channel</p>
                <SegmentedControl
                  label="Channel"
                  value={channel}
                  onChange={setChannel}
                  options={(Object.keys(ORDER_CHANNEL_LABELS) as OrderChannel[]).map((c) => ({ value: c, label: ORDER_CHANNEL_LABELS[c] }))}
                />
              </div>
              <SelectField label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as OrderPriority)}>
                {(Object.keys(PRIORITY_LABELS) as OrderPriority[]).map((p) => (
                  <option key={p} value={p}>
                    {PRIORITY_LABELS[p]}
                  </option>
                ))}
              </SelectField>
              <TextField id="order-date" label="Order date" type="date" value={orderDate} max={todayIso()} onChange={(e) => setOrderDate(e.target.value)} error={errors.orderDate} required />
              <TextField
                id="promised-date"
                label="Promised delivery date"
                type="date"
                value={promisedDate}
                min={orderDate}
                onChange={(e) => setPromisedDate(e.target.value)}
                error={errors.promisedDate}
                required
              />
            </div>
            <div>
              <p className="mb-2 text-sm font-medium text-charcoal-700">Garment due dates</p>
              <p className="mb-3 text-xs text-charcoal-400">Leave blank to use the promised delivery date.</p>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {garments.map((g, i) => (
                  <TextField
                    key={g.key}
                    id={`g${i}-due`}
                    label={`Garment ${i + 1} · ${typeName(g.garmentTypeId)}`}
                    type="date"
                    value={g.dueDate}
                    min={orderDate}
                    max={promisedDate || undefined}
                    onChange={(e) => updateGarment(g.key, { dueDate: e.target.value })}
                    error={errors[`g${i}.due`]}
                  />
                ))}
              </div>
            </div>
            <TextAreaField label="Order notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
          </div>
        </Card>
      )}

      {step === 4 && (
        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <Card title="Garment prices">
            <div className="divide-y divide-champagne-100">
              {garments.map((g, i) => (
                <div key={g.key} className="grid items-start gap-3 px-5 py-4 sm:grid-cols-[1fr_160px_120px]">
                  <div>
                    <p className="font-medium text-charcoal-800">{`Garment ${i + 1} · ${typeName(g.garmentTypeId)}`}</p>
                    <p className="text-xs text-charcoal-400">{`Quantity ${g.quantity}`}</p>
                  </div>
                  <TextField
                    id={`g${i}-price`}
                    label="Unit price (₹)"
                    inputMode="decimal"
                    value={g.unitPrice}
                    onChange={(e) => updateGarment(g.key, { unitPrice: e.target.value })}
                    error={errors[`g${i}.price`]}
                    maxLength={13}
                    required
                  />
                  <div className="text-right">
                    <p className="text-xs text-charcoal-400">Line total</p>
                    <p className="font-medium tabular-nums">{formatMoney(lineTotal(g))}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <div className="space-y-6">
            <Card title="Summary">
              <div className="space-y-3 p-5 text-sm">
                <div className="flex justify-between">
                  <span>Garments total</span>
                  <span className="tabular-nums">{formatMoney(subtotal)}</span>
                </div>
                <TextField id="order-discount" label="Discount (₹)" inputMode="decimal" value={discount} onChange={(e) => setDiscount(e.target.value)} error={errors.discount} maxLength={13} />
                <div className="flex justify-between border-t border-champagne-100 pt-3 text-base font-semibold">
                  <span>Order total</span>
                  <span className="tabular-nums">{formatMoney(total)}</span>
                </div>
                <p className="text-xs text-charcoal-400">Totals are recalculated by the server when the order is saved. Taxes are added with billing.</p>
              </div>
            </Card>
            {canPay && (
              <Card title="Advance payment">
                <div className="space-y-4 p-5">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <TextField id="advance-amount" label="Amount (₹)" inputMode="decimal" value={advance.amount} onChange={(e) => setAdvance({ ...advance, amount: e.target.value })} error={errors.advance} maxLength={13} />
                    <SelectField label="Method" value={advance.method} onChange={(e) => setAdvance({ ...advance, method: e.target.value as PaymentMethod })}>
                      {METHODS.map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_METHOD_LABELS[m]}
                        </option>
                      ))}
                    </SelectField>
                  </div>
                  <TextField label="Reference" value={advance.reference} onChange={(e) => setAdvance({ ...advance, reference: e.target.value })} maxLength={80} hint="UPI or card transaction reference (optional)." />
                  <p className="text-xs text-charcoal-400">The advance is recorded when the order is confirmed.</p>
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      {step === 5 && (
        <div className="space-y-6">
          <Card title="Order summary">
            <div className="grid gap-4 p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-charcoal-400">Customer</p>
                <p className="font-medium">{customer?.fullName}</p>
                <p className="text-xs text-charcoal-500">{customer?.customerCode}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-charcoal-400">Channel · priority</p>
                <p className="font-medium">{`${ORDER_CHANNEL_LABELS[channel]} · ${PRIORITY_LABELS[priority]}`}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-charcoal-400">Order date</p>
                <p className="font-medium">{formatDate(orderDate)}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-charcoal-400">Promised delivery</p>
                <p className="font-medium">{formatDate(promisedDate)}</p>
              </div>
            </div>
          </Card>
          <Card title="Garments">
            <ul className="divide-y divide-champagne-100">
              {reviewRows.map(({ g, design }, i) => (
                <li key={g.key} className="grid gap-2 px-5 py-4 text-sm sm:grid-cols-[1fr_auto]">
                  <div>
                    <p className="font-medium text-charcoal-800">{`${i + 1}. ${typeName(g.garmentTypeId)} × ${g.quantity}`}</p>
                    {design && <p className="text-charcoal-500">{design}</p>}
                    <p className="text-xs text-charcoal-400">
                      {`Measurements: ${measurementText(g.measurement)} · Due ${g.dueDate ? formatDate(g.dueDate) : "with the order"}${g.files.length ? ` · ${g.files.length} file(s)` : ""}`}
                    </p>
                  </div>
                  <p className="font-medium tabular-nums sm:text-right">{g.unitPrice ? formatMoney(lineTotal(g)) : "Price not set"}</p>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-champagne-100 px-5 py-4 text-sm">
              <div className="flex justify-between">
                <span>Garments total</span>
                <span className="tabular-nums">{formatMoney(subtotal)}</span>
              </div>
              {discountValue > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span className="tabular-nums">{`− ${formatMoney(discountValue)}`}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-semibold">
                <span>Order total</span>
                <span className="tabular-nums">{formatMoney(total)}</span>
              </div>
              {advance.amount && (
                <div className="flex justify-between text-charcoal-600">
                  <span>{`Advance (${PAYMENT_METHOD_LABELS[advance.method]})`}</span>
                  <span className="tabular-nums">{formatMoney(Number(advance.amount) || 0)}</span>
                </div>
              )}
            </div>
          </Card>
          {notes.trim() && (
            <Card title="Notes">
              <p className="whitespace-pre-line p-5 text-sm text-charcoal-700">{notes}</p>
            </Card>
          )}
        </div>
      )}

      <div className="sticky bottom-0 z-20 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-champagne-200 bg-ivory/95 py-4 backdrop-blur">
        <div>
          {step > 0 && (
            <Button variant="ghost" icon="chevronLeft" onClick={() => goTo(step - 1)}>
              Back
            </Button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton href="/orders" variant="ghost">
            Cancel
          </LinkButton>
          {canSaveDraft && (
            <Button variant="secondary" onClick={() => submit(false)} loading={saving === "draft"} disabled={!!saving}>
              Save as draft
            </Button>
          )}
          {step < STEPS.length - 1 ? (
            <Button onClick={next}>
              Next
              <Icon name="chevronRight" size={16} />
            </Button>
          ) : (
            <Button icon="check" onClick={() => submit(true)} loading={saving === "confirm"} disabled={!!saving}>
              Confirm order
            </Button>
          )}
        </div>
      </div>
    </>
  );
}

export default function NewOrderPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <NewOrderView />
    </Suspense>
  );
}
