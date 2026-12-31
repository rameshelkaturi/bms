"use client";

import { useState } from "react";
import { useInventoryItemsQuery, useReceiveStockMutation, useSaveSupplierMutation, useSuppliersQuery } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { formatMoney, todayIso } from "@/lib/format";
import { UNIT_SYMBOLS } from "@/lib/labels";
import type { InventoryItem, Supplier } from "@/lib/types";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { QUANTITY_RE } from "./ItemDialogs";

const COST_RE = /^\d{1,10}(\.\d{1,2})?$/;

export function SupplierDialog({ supplier, onClose }: { supplier?: Supplier; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: supplier?.name ?? "",
    contactName: supplier?.contactName ?? "",
    mobile: supplier?.mobile ?? "",
    email: supplier?.email ?? "",
    address: supplier?.address ?? "",
    notes: supplier?.notes ?? "",
    active: supplier?.active ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [save, { isLoading }] = useSaveSupplierMutation();

  const submit = async () => {
    if (!form.name.trim()) {
      setErrors({ name: "This field is required." });
      return;
    }
    setErrors({});
    setError(undefined);
    try {
      await save({
        id: supplier?.id,
        body: {
          name: form.name.trim(),
          contactName: form.contactName.trim() || undefined,
          mobile: form.mobile.trim() || undefined,
          email: form.email.trim() || undefined,
          address: form.address.trim() || undefined,
          notes: form.notes.trim() || undefined,
          active: form.active,
          rowVersion: supplier?.rowVersion,
        },
      }).unwrap();
      toast.success(supplier ? "Supplier saved." : "Supplier added.");
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={supplier ? "Edit supplier" : "New supplier"}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            {supplier ? "Save changes" : "Add supplier"}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField label="Supplier name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} maxLength={120} required />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Contact person" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} error={errors.contactName} maxLength={120} />
          <TextField label="Mobile" inputMode="tel" value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} error={errors.mobile} maxLength={20} />
          <TextField label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errors.email} maxLength={254} className="sm:col-span-2" />
        </div>
        <TextAreaField label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} maxLength={500} rows={2} />
        <TextAreaField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} rows={2} />
        {supplier && <CheckboxField label="Active" description="Inactive suppliers can't be used for new purchases." checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
      </div>
    </Dialog>
  );
}

interface Line {
  key: number;
  item: InventoryItem;
  quantity: string;
  unitCost: string;
}

function toLine(item: InventoryItem, key: number): Line {
  return { key, item, quantity: "", unitCost: "" };
}

export function ReceiptDialog({ initialItem, onClose }: { initialItem?: InventoryItem; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    supplierId: initialItem?.supplierId ? String(initialItem.supplierId) : "",
    billNumber: "",
    receivedDate: todayIso(),
    notes: "",
  });
  const [lines, setLines] = useState<Line[]>(initialItem ? [toLine(initialItem, 0)] : []);
  const [nextKey, setNextKey] = useState(1);
  const [search, setSearch] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const { data: suppliers } = useSuppliersQuery();
  // A preselected supplier that is no longer active isn't offered, so don't submit it unseen.
  const supplierId = suppliers?.some((s) => String(s.id) === form.supplierId) ? form.supplierId : "";
  const { data: matches } = useInventoryItemsQuery({ q: search.trim(), size: 8 }, { skip: !search.trim() });
  const [receive, { isLoading }] = useReceiveStockMutation();

  const total = lines.reduce((sum, l) => sum + (QUANTITY_RE.test(l.quantity) && COST_RE.test(l.unitCost) ? Math.round(Number(l.quantity) * Number(l.unitCost) * 100) / 100 : 0), 0);

  const addLine = (item: InventoryItem) => {
    setLines([...lines, toLine(item, nextKey)]);
    setNextKey(nextKey + 1);
    setSearch("");
  };
  const updateLine = (key: number, changes: Partial<Line>) => setLines(lines.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!supplierId) e.supplierId = "Choose a supplier.";
    if (!form.receivedDate) e.receivedDate = "This field is required.";
    else if (form.receivedDate > todayIso()) e.receivedDate = "The date can't be in the future.";
    if (lines.length === 0) e.lines = "Add at least one item.";
    lines.forEach((l, i) => {
      if (!QUANTITY_RE.test(l.quantity.trim()) || Number(l.quantity) <= 0) e[`lines[${i}].quantity`] = "Enter a quantity above zero.";
      if (l.unitCost.trim() && !COST_RE.test(l.unitCost.trim())) e[`lines[${i}].unitCost`] = "Enter a valid amount.";
    });
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await receive({
        supplierId: Number(supplierId),
        billNumber: form.billNumber.trim() || undefined,
        receivedDate: form.receivedDate,
        notes: form.notes.trim() || undefined,
        lines: lines.map((l) => ({ itemId: l.item.id, quantity: Number(l.quantity), unitCost: l.unitCost.trim() ? Number(l.unitCost) : undefined })),
      }).unwrap();
      toast.success("Purchase recorded and stock updated.");
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title="Record purchase"
      description="Stock is added as soon as the purchase is saved. Saved purchases can't be edited; correct mistakes with a stock adjustment."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save purchase
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Supplier" value={supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} error={errors.supplierId} required>
            <option value="">Choose…</option>
            {suppliers?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
          <TextField label="Bill number" value={form.billNumber} onChange={(e) => setForm({ ...form, billNumber: e.target.value })} maxLength={60} />
          <TextField label="Received on" type="date" value={form.receivedDate} max={todayIso()} onChange={(e) => setForm({ ...form, receivedDate: e.target.value })} error={errors.receivedDate} required />
        </div>

        <div>
          <TextField label="Add item" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or SKU" hint={errors.lines} />
          {search.trim() && matches && (
            <ul className="mt-1 divide-y divide-champagne-100 rounded-lg border border-champagne-200 bg-white" aria-label="Matching items">
              {matches.items.length === 0 && <li className="px-3 py-2 text-sm text-charcoal-500">No active stock items match.</li>}
              {matches.items.map((i) => (
                <li key={i.id}>
                  <button type="button" onClick={() => addLine(i)} className="w-full px-3 py-2 text-left text-sm hover:bg-champagne-50">
                    {`${i.sku} · ${i.name}`}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {lines.map((l, i) => (
          <fieldset key={l.key} className="rounded-lg border border-champagne-200 p-3">
            <legend className="px-1 text-sm font-medium">{`${l.item.sku} · ${l.item.name}`}</legend>
            <div className="flex flex-wrap items-start gap-3">
              <TextField label={`Quantity (${UNIT_SYMBOLS[l.item.unit]})`} inputMode="decimal" value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: e.target.value })} error={errors[`lines[${i}].quantity`]} maxLength={13} className="w-40" />
              <TextField label="Cost per unit (₹)" inputMode="decimal" value={l.unitCost} onChange={(e) => updateLine(l.key, { unitCost: e.target.value })} error={errors[`lines[${i}].unitCost`]} maxLength={13} className="w-40" />
              <Button size="sm" variant="ghost" icon="trash" className="mt-7" onClick={() => setLines(lines.filter((x) => x.key !== l.key))}>
                Remove
              </Button>
            </div>
          </fieldset>
        ))}

        <TextAreaField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} rows={2} />
        <p className="text-right text-sm font-semibold">{`Total cost ${formatMoney(total)}`}</p>
      </div>
    </Dialog>
  );
}
