"use client";

import { useState } from "react";
import { useAdjustStockMutation, useConsumeStockMutation, useSaveInventoryItemMutation, useSuppliersQuery } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { INVENTORY_CATEGORY_LABELS, UNIT_LABELS, UNIT_SYMBOLS } from "@/lib/labels";
import { formatNumber } from "@/lib/format";
import type { InventoryCategory, InventoryItem, InventoryUnit } from "@/lib/types";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SegmentedControl, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";

export const QUANTITY_RE = /^\d{1,9}(\.\d{1,3})?$/;

export function formatStock(value: number, unit: InventoryUnit) {
  return `${formatNumber(value, 3)} ${UNIT_SYMBOLS[unit]}`;
}

function Footer({ label, loading, onClose }: { label: string; loading: boolean; onClose: () => void }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" loading={loading}>
        {label}
      </Button>
    </>
  );
}

export function ItemDialog({ item, onClose, onSaved }: { item?: InventoryItem; onClose: () => void; onSaved?: (item: InventoryItem) => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    sku: item?.sku ?? "",
    name: item?.name ?? "",
    category: item?.category ?? ("FABRIC" as InventoryCategory),
    unit: item?.unit ?? ("METRE" as InventoryUnit),
    reorderLevel: item ? String(item.reorderLevel) : "0",
    supplierId: item?.supplierId ? String(item.supplierId) : "",
    notes: item?.notes ?? "",
    active: item?.active ?? true,
  });
  // The version the user started editing, so a concurrent change is reported instead of overwritten.
  const [baseVersion] = useState(item?.rowVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const { data: suppliers } = useSuppliersQuery({ includeInactive: true });
  const [save, { isLoading }] = useSaveInventoryItemMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!form.sku.trim()) e.sku = "This field is required.";
    else if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(form.sku.trim())) e.sku = "Use letters, numbers, dots, dashes or underscores.";
    if (!form.name.trim()) e.name = "This field is required.";
    if (!QUANTITY_RE.test(form.reorderLevel.trim())) e.reorderLevel = "Enter a number with at most 3 decimals.";
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      const saved = await save({
        id: item?.id,
        body: {
          sku: form.sku.trim(),
          name: form.name.trim(),
          category: form.category,
          unit: form.unit,
          reorderLevel: Number(form.reorderLevel),
          supplierId: form.supplierId ? Number(form.supplierId) : undefined,
          notes: form.notes.trim() || undefined,
          active: form.active,
          rowVersion: baseVersion,
        },
      }).unwrap();
      toast.success(item ? "Stock item saved." : "Stock item added.");
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onClose={onClose} title={item ? "Edit stock item" : "New stock item"} onSubmit={submit} footer={<Footer label={item ? "Save changes" : "Add item"} loading={isLoading} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} error={errors.sku} maxLength={40} required />
          <TextField label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={errors.name} maxLength={120} required />
          <SelectField label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as InventoryCategory })}>
            {(Object.keys(INVENTORY_CATEGORY_LABELS) as InventoryCategory[]).map((c) => (
              <option key={c} value={c}>
                {INVENTORY_CATEGORY_LABELS[c]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Unit" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as InventoryUnit })} hint="Can't change after stock moves." error={errors.unit}>
            {(Object.keys(UNIT_LABELS) as InventoryUnit[]).map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </SelectField>
          <TextField label="Reorder level" inputMode="decimal" value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} error={errors.reorderLevel} hint="Alert at or below this. 0 turns alerts off." maxLength={13} />
          <SelectField label="Preferred supplier" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} error={errors.supplierId}>
            <option value="">None</option>
            {suppliers
              ?.filter((s) => s.active || s.id === item?.supplierId)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </SelectField>
        </div>
        <TextAreaField label="Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={500} rows={2} />
        {item && <CheckboxField label="Active" description="Inactive items can't be received or used." checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
      </div>
    </Dialog>
  );
}

export function UseStockDialog({ item, onClose }: { item: InventoryItem; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({ quantity: "", garmentCode: "", reason: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [consume, { isLoading }] = useConsumeStockMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!QUANTITY_RE.test(form.quantity.trim()) || Number(form.quantity) <= 0) e.quantity = "Enter a quantity above zero.";
    else if (Number(form.quantity) > item.stockQuantity) e.quantity = `Only ${formatStock(item.stockQuantity, item.unit)} is in stock.`;
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await consume({
        id: item.id,
        body: { quantity: Number(form.quantity), garmentCode: form.garmentCode.trim() || undefined, reason: form.reason.trim() || undefined },
      }).unwrap();
      toast.success("Stock usage recorded.");
      onClose();
    } catch (err) {
      setErrors(fieldErrors(err));
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onClose={onClose} title="Use stock" description={`In stock: ${formatStock(item.stockQuantity, item.unit)}`} onSubmit={submit} footer={<Footer label="Record usage" loading={isLoading} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField label={`Quantity (${UNIT_SYMBOLS[item.unit]})`} inputMode="decimal" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} error={errors.quantity} maxLength={13} required />
        <TextField label="Garment code" value={form.garmentCode} onChange={(e) => setForm({ ...form, garmentCode: e.target.value })} error={errors.garmentCode} hint="Optional, for example TN-2026-00001-01." maxLength={24} />
        <TextAreaField label="Note" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} maxLength={500} rows={2} />
      </div>
    </Dialog>
  );
}

export function AdjustStockDialog({ item, onClose }: { item: InventoryItem; onClose: () => void }) {
  const toast = useToast();
  const [direction, setDirection] = useState<"ADD" | "REMOVE">("ADD");
  const [form, setForm] = useState({ quantity: "", reason: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [adjust, { isLoading }] = useAdjustStockMutation();

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!QUANTITY_RE.test(form.quantity.trim()) || Number(form.quantity) <= 0) e.quantity = "Enter a quantity above zero.";
    if (!form.reason.trim()) e.reason = "This field is required.";
    setErrors(e);
    setError(undefined);
    if (Object.keys(e).length) return;
    try {
      await adjust({ id: item.id, body: { change: direction === "ADD" ? Number(form.quantity) : -Number(form.quantity), reason: form.reason.trim() } }).unwrap();
      toast.success("Stock adjusted.");
      onClose();
    } catch (err) {
      const fields = fieldErrors(err);
      setErrors({ ...fields, quantity: fields.change ?? "" });
      setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onClose={onClose} title="Adjust stock" description={`In stock: ${formatStock(item.stockQuantity, item.unit)}. Use this for opening stock, counting differences and damage.`} onSubmit={submit} footer={<Footer label="Save adjustment" loading={isLoading} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <SegmentedControl label="Direction" value={direction} onChange={setDirection} options={[{ value: "ADD", label: "Add stock" }, { value: "REMOVE", label: "Remove stock" }]} />
        <TextField label={`Quantity (${UNIT_SYMBOLS[item.unit]})`} inputMode="decimal" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} error={errors.quantity} maxLength={13} required />
        <TextAreaField label="Reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} error={errors.reason} maxLength={500} rows={2} required />
      </div>
    </Dialog>
  );
}
