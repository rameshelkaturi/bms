"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLazyMobileMatchesQuery } from "@/lib/api";
import type { AddressInput, Customer, CustomerInput } from "@/lib/types";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Feedback";
import { CHANNELS, SOURCES } from "./options";
import { AddressFields, emptyAddress, trimAddress, validateAddress } from "./AddressFields";
import { CHANNEL_LABELS, SOURCE_LABELS } from "@/lib/labels";

const MOBILE_RE = /^(\+[1-9][0-9]{7,14}|[6-9][0-9]{9})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Mirrors the server's mobile normalization so the duplicate check and validation agree with it. */
export function normalizeMobile(value: string): string {
  let compact = value.trim().replace(/[\s\-().]/g, "");
  if (compact.startsWith("00")) compact = `+${compact.slice(2)}`;
  if (compact.startsWith("+91") && compact.length === 13) return compact.slice(3);
  if (compact.startsWith("0") && compact.length === 11) return compact.slice(1);
  return compact;
}

export interface CustomerFormState {
  fullName: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  preferredLanguage: "" | "EN" | "TE";
  preferredContactChannel: NonNullable<CustomerInput["preferredContactChannel"]>;
  source: CustomerInput["source"];
  notes: string;
  marketingConsent: boolean;
  includeAddress: boolean;
  address: AddressInput;
}

export function formFromCustomer(c?: Customer): CustomerFormState {
  return {
    fullName: c?.fullName ?? "",
    mobile: c?.mobile ?? "",
    alternateMobile: c?.alternateMobile ?? "",
    email: c?.email ?? "",
    preferredLanguage: c?.preferredLanguage ?? "",
    preferredContactChannel: c?.preferredContactChannel ?? "PHONE",
    source: c?.source ?? "WALK_IN",
    notes: c?.notes ?? "",
    marketingConsent: c?.marketingConsent ?? false,
    includeAddress: false,
    address: emptyAddress(),
  };
}

export function toCustomerInput(f: CustomerFormState, rowVersion?: number): CustomerInput {
  return {
    fullName: f.fullName.trim(),
    mobile: f.mobile.trim(),
    alternateMobile: f.alternateMobile.trim() || undefined,
    email: f.email.trim() || undefined,
    preferredLanguage: f.preferredLanguage || undefined,
    preferredContactChannel: f.preferredContactChannel,
    source: f.source,
    notes: f.notes.trim() || undefined,
    marketingConsent: f.marketingConsent,
    address: f.includeAddress ? { ...trimAddress(f.address), defaultAddress: true } : undefined,
    rowVersion,
  };
}

export function validateCustomer(f: CustomerFormState): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.fullName.trim()) e.fullName = "This field is required.";
  if (!f.mobile.trim()) e.mobile = "This field is required.";
  else if (!MOBILE_RE.test(normalizeMobile(f.mobile))) e.mobile = "Enter a valid mobile number.";
  if (f.alternateMobile.trim() && !MOBILE_RE.test(normalizeMobile(f.alternateMobile))) e.alternateMobile = "Enter a valid mobile number.";
  if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) e.email = "Enter a valid email address.";
  if (f.preferredContactChannel === "EMAIL" && !f.email.trim()) e.email = "Email is required when email is the preferred contact.";
  if (f.includeAddress) Object.assign(e, validateAddress(f.address, "address."));
  return e;
}

/** Customer fields with an inline duplicate-mobile warning; duplicates are allowed because families often share a number. */
export function CustomerFormFields({
  value,
  onChange,
  errors,
  excludeId,
  allowAddress,
}: {
  value: CustomerFormState;
  onChange: (next: CustomerFormState) => void;
  errors: Record<string, string>;
  excludeId?: number;
  allowAddress?: boolean;
}) {
  const [checkMobile, { data: matches }] = useLazyMobileMatchesQuery();
  const [checked, setChecked] = useState<string>();
  const set = <K extends keyof CustomerFormState>(key: K, v: CustomerFormState[K]) => onChange({ ...value, [key]: v });
  const normalized = normalizeMobile(value.mobile);

  useEffect(() => {
    if (!MOBILE_RE.test(normalized) || normalized === checked) return;
    const timer = setTimeout(() => {
      setChecked(normalized);
      checkMobile(normalized, true);
    }, 400);
    return () => clearTimeout(timer);
  }, [normalized, checked, checkMobile]);

  const duplicates = (checked === normalized ? (matches ?? []) : []).filter((m) => m.id !== excludeId);

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Full name"
          value={value.fullName}
          onChange={(e) => set("fullName", e.target.value)}
          error={errors.fullName}
          maxLength={120}
          autoComplete="off"
          required
          className="sm:col-span-2"
        />
        <TextField
          label="Mobile"
          type="tel"
          inputMode="tel"
          value={value.mobile}
          onChange={(e) => set("mobile", e.target.value)}
          error={errors.mobile}
          hint="10-digit Indian mobile, or international number with +country code."
          maxLength={20}
          autoComplete="off"
          required
        />
        <TextField
          label="Alternate mobile"
          type="tel"
          inputMode="tel"
          value={value.alternateMobile}
          onChange={(e) => set("alternateMobile", e.target.value)}
          error={errors.alternateMobile}
          maxLength={20}
          autoComplete="off"
        />
      </div>
      {duplicates.length > 0 && (
        <Alert tone="warning">
          <p className="font-medium">{`${duplicates.length} existing customer(s) use this mobile number. You can still continue if this is a different person.`}</p>
          <ul className="mt-1 space-y-0.5">
            {duplicates.slice(0, 5).map((d) => (
              <li key={d.id}>
                <Link href={`/customers/${d.id}`} target="_blank" rel="noopener" className="underline">
                  {d.fullName} ({d.customerCode})
                </Link>
                {!d.active && " · Inactive"}
              </li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Email"
          type="email"
          inputMode="email"
          value={value.email}
          onChange={(e) => set("email", e.target.value)}
          error={errors.email}
          maxLength={254}
          autoComplete="off"
          className="sm:col-span-2"
        />
        <SelectField
          label="Preferred contact"
          value={value.preferredContactChannel}
          onChange={(e) => set("preferredContactChannel", e.target.value as CustomerFormState["preferredContactChannel"])}
          error={errors.preferredContactChannel}
        >
          {CHANNELS.map((c) => (
            <option key={c} value={c}>
              {CHANNEL_LABELS[c]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Preferred language"
          value={value.preferredLanguage}
          onChange={(e) => set("preferredLanguage", e.target.value as CustomerFormState["preferredLanguage"])}
        >
          <option value="">Not specified</option>
          <option value="EN">English</option>
          <option value="TE">Telugu</option>
        </SelectField>
        <SelectField
          label="Source"
          value={value.source}
          onChange={(e) => set("source", e.target.value as CustomerFormState["source"])}
          error={errors.source}
          required
        >
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {SOURCE_LABELS[s]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label="Notes"
        value={value.notes}
        onChange={(e) => set("notes", e.target.value)}
        error={errors.notes}
        maxLength={2000}
        hint="Preferences, occasions or anything useful for the team."
      />
      <CheckboxField
        label="Marketing consent"
        description="Customer agrees to receive offers and new collection updates."
        checked={value.marketingConsent}
        onChange={(e) => set("marketingConsent", e.target.checked)}
      />
      {allowAddress && (
        <div className="rounded-lg border border-champagne-200 bg-champagne-50/50 p-4">
          <CheckboxField label="Add an address now" checked={value.includeAddress} onChange={(e) => set("includeAddress", e.target.checked)} />
          {value.includeAddress && (
            <div className="mt-4">
              <AddressFields value={value.address} onChange={(a) => set("address", a)} errors={errors} prefix="address." hideDefault />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
