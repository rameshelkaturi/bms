"use client";

import type { AddressInput } from "@/lib/types";
import { CheckboxField, SelectField, TextField } from "@/components/ui/Field";
import { INDIAN_STATES } from "./options";

export function emptyAddress(): AddressInput {
  return { label: "Home", line1: "", line2: "", city: "", state: "Telangana", postalCode: "", defaultAddress: false };
}

export function validateAddress(a: AddressInput, prefix = ""): Record<string, string> {
  const e: Record<string, string> = {};
  if (!a.label.trim()) e[`${prefix}label`] = "This field is required.";
  if (!a.line1.trim()) e[`${prefix}line1`] = "This field is required.";
  if (!a.city.trim()) e[`${prefix}city`] = "This field is required.";
  if (!a.state.trim()) e[`${prefix}state`] = "This field is required.";
  if (!/^[1-9][0-9]{5}$/.test(a.postalCode.trim())) e[`${prefix}postalCode`] = "Enter a valid 6-digit PIN code.";
  return e;
}

export function trimAddress(a: AddressInput): AddressInput {
  return {
    ...a,
    label: a.label.trim(),
    line1: a.line1.trim(),
    line2: a.line2?.trim() || undefined,
    city: a.city.trim(),
    state: a.state.trim(),
    postalCode: a.postalCode.trim(),
  };
}

export function AddressFields({
  value,
  onChange,
  errors,
  prefix = "",
  hideDefault,
}: {
  value: AddressInput;
  onChange: (a: AddressInput) => void;
  errors: Record<string, string>;
  prefix?: string;
  hideDefault?: boolean;
}) {
  const set = <K extends keyof AddressInput>(key: K, v: AddressInput[K]) => onChange({ ...value, [key]: v });
  const states = INDIAN_STATES.includes(value.state) ? INDIAN_STATES : [value.state, ...INDIAN_STATES];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <TextField label="Label" value={value.label} onChange={(e) => set("label", e.target.value)} error={errors[`${prefix}label`]} maxLength={40} required />
      <TextField
        label="PIN code"
        inputMode="numeric"
        value={value.postalCode}
        onChange={(e) => set("postalCode", e.target.value.replace(/\D/g, "").slice(0, 6))}
        error={errors[`${prefix}postalCode`]}
        required
      />
      <TextField label="Address line 1" value={value.line1} onChange={(e) => set("line1", e.target.value)} error={errors[`${prefix}line1`]} maxLength={200} required className="sm:col-span-2" />
      <TextField label="Address line 2" value={value.line2 ?? ""} onChange={(e) => set("line2", e.target.value)} error={errors[`${prefix}line2`]} maxLength={200} className="sm:col-span-2" />
      <TextField label="City" value={value.city} onChange={(e) => set("city", e.target.value)} error={errors[`${prefix}city`]} maxLength={80} required />
      <SelectField label="State" value={value.state} onChange={(e) => set("state", e.target.value)} error={errors[`${prefix}state`]} required>
        {states.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </SelectField>
      {!hideDefault && (
        <CheckboxField
          className="sm:col-span-2"
          label="Use as default address"
          checked={value.defaultAddress}
          onChange={(e) => set("defaultAddress", e.target.checked)}
        />
      )}
    </div>
  );
}
