"use client";

import { unitSymbol } from "@/lib/format";
import type { LengthUnit, TemplateField } from "@/lib/types";
import { SelectField, TextField } from "@/components/ui/Field";
import { rangeText, type Draft } from "./fieldDraft";

/** Template-driven measurement inputs (MR-04). Errors are keyed "values.<fieldKey>". */
export function MeasurementFields({
  fields,
  draft,
  onChange,
  unit,
  errors,
  hintFor,
  idPrefix = "",
}: {
  fields: TemplateField[];
  draft: Draft;
  onChange: (draft: Draft) => void;
  unit: LengthUnit;
  errors: Record<string, string>;
  hintFor?: (field: TemplateField) => string | undefined;
  idPrefix?: string;
}) {
  return (
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((f) => {
        const key = `values.${f.fieldKey}`;
        const previous = hintFor?.(f);
        const hint = [rangeText(f, unit), previous].filter(Boolean).join(" · ") || undefined;
        const set = (v: string) => onChange({ ...draft, [f.fieldKey]: v });
        const id = idPrefix ? `${idPrefix}-${f.fieldKey}` : undefined;
        if (f.dataType === "CHOICE" || f.dataType === "BOOLEAN") {
          return (
            <SelectField key={f.fieldKey} id={id} label={f.label} value={draft[f.fieldKey] ?? ""} onChange={(e) => set(e.target.value)} error={errors[key]} hint={previous} required={f.required}>
              <option value="">Select…</option>
              {f.dataType === "BOOLEAN" ? (
                <>
                  <option value="true">Yes</option>
                  <option value="false">No</option>
                </>
              ) : (
                f.choices?.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))
              )}
            </SelectField>
          );
        }
        const numeric = f.dataType === "LENGTH" || f.dataType === "NUMBER";
        return (
          <TextField
            key={f.fieldKey}
            id={id}
            label={f.dataType === "LENGTH" ? `${f.label} (${unitSymbol(unit)})` : f.label}
            value={draft[f.fieldKey] ?? ""}
            onChange={(e) => set(e.target.value)}
            inputMode={numeric ? "decimal" : undefined}
            error={errors[key]}
            hint={hint}
            required={f.required}
            maxLength={numeric ? 10 : 500}
            autoComplete="off"
            className={f.dataType === "TEXT" ? "sm:col-span-2 lg:col-span-3" : ""}
          />
        );
      })}
    </div>
  );
}
