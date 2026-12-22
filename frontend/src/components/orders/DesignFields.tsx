"use client";

import type { Design } from "@/lib/types";
import { DESIGN_FIELD_LABELS } from "@/lib/labels";
import { DescriptionList } from "@/components/ui/Feedback";
import { TextAreaField, TextField } from "@/components/ui/Field";

const SHORT_FIELDS = [
  { key: "style", max: 120, hint: "For example: boat neck blouse, A-line kurti" },
  { key: "fabric", max: 200, hint: "Type and who supplies it" },
  { key: "colour", max: 80 },
  { key: "neckline", max: 80 },
  { key: "sleeve", max: 80 },
  { key: "lining", max: 80 },
  { key: "embellishment", max: 200, hint: "Embroidery, beads, lace…" },
] as const;

/** Design specification inputs for one garment (FR-011). */
export function DesignFields({ value, onChange, idPrefix }: { value: Design; onChange: (design: Design) => void; idPrefix: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {SHORT_FIELDS.map((f) => (
        <TextField
          key={f.key}
          id={`${idPrefix}-${f.key}`}
          label={DESIGN_FIELD_LABELS[f.key]}
          value={value[f.key] ?? ""}
          onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
          maxLength={f.max}
          hint={"hint" in f ? f.hint : undefined}
        />
      ))}
      <TextAreaField
        id={`${idPrefix}-instructions`}
        label={DESIGN_FIELD_LABELS.instructions}
        value={value.instructions ?? ""}
        onChange={(e) => onChange({ ...value, instructions: e.target.value })}
        maxLength={2000}
        rows={2}
        className="sm:col-span-2 lg:col-span-3"
      />
    </div>
  );
}

/** Trims every design value and drops blanks before sending. */
export function cleanDesign(d: Design): Design | undefined {
  const entries = Object.entries(d)
    .map(([k, v]) => [k, typeof v === "string" ? v.trim() : v] as const)
    .filter(([, v]) => !!v);
  return entries.length ? (Object.fromEntries(entries) as Design) : undefined;
}

export function DesignSummary({ design }: { design: Design }) {
  const items = (Object.keys(DESIGN_FIELD_LABELS) as (keyof Design)[])
    .filter((k) => k !== "instructions" && design[k])
    .map((k) => ({ label: DESIGN_FIELD_LABELS[k], value: design[k] }));
  if (!items.length && !design.instructions) {
    return <p className="text-sm text-charcoal-400">No design details recorded.</p>;
  }
  return (
    <div className="space-y-4">
      {items.length > 0 && <DescriptionList items={items} />}
      {design.instructions && (
        <div className="rounded-lg bg-champagne-50 p-3">
          <p className="text-xs font-medium uppercase tracking-wide text-charcoal-400">{DESIGN_FIELD_LABELS.instructions}</p>
          <p className="mt-1 whitespace-pre-line text-sm text-charcoal-700">{design.instructions}</p>
        </div>
      )}
    </div>
  );
}
