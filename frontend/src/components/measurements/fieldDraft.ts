import { cmToUnit, lengthIn, unitSymbol } from "@/lib/format";
import type { LengthUnit, MeasurementInputValue, MeasurementValue, TemplateField } from "@/lib/types";

/** Measurement entry as typed by the user, keyed by field key. */
export type Draft = Record<string, string>;

export const NUMBER_RE = /^\d+(\.\d{1,2})?$/;

export function toCm(value: number, unit: LengthUnit) {
  return unit === "IN" ? value * 2.54 : value;
}

export function activeFields(fields: TemplateField[]): TemplateField[] {
  return fields.filter((f) => f.active).sort((a, b) => a.displayOrder - b.displayOrder);
}

/** Pre-fills entry fields from saved values, showing lengths in the chosen unit. */
export function draftFrom(fields: TemplateField[], values: MeasurementValue[] | undefined, unit: LengthUnit): Draft {
  const draft: Draft = {};
  for (const f of fields) {
    const v = values?.find((x) => x.fieldKey === f.fieldKey);
    if (!v) {
      draft[f.fieldKey] = "";
    } else if (f.dataType === "LENGTH") {
      const n = lengthIn(v, unit);
      draft[f.fieldKey] = n == null ? "" : String(n);
    } else if (f.dataType === "NUMBER") {
      draft[f.fieldKey] = v.numberValue == null ? "" : String(v.numberValue);
    } else if (f.dataType === "BOOLEAN") {
      draft[f.fieldKey] = v.booleanValue == null ? "" : String(v.booleanValue);
    } else {
      draft[f.fieldKey] = v.textValue ?? "";
    }
  }
  return draft;
}

/** Converts typed lengths when the user switches between inches and centimetres. */
export function convertDraft(draft: Draft, fields: TemplateField[], from: LengthUnit, to: LengthUnit): Draft {
  const converted = { ...draft };
  for (const f of fields) {
    const raw = draft[f.fieldKey]?.trim();
    if (f.dataType === "LENGTH" && raw && NUMBER_RE.test(raw)) {
      converted[f.fieldKey] = String(cmToUnit(toCm(Number(raw), from), to));
    }
  }
  return converted;
}

export function rangeText(f: TemplateField, unit: LengthUnit): string | undefined {
  if (f.dataType === "LENGTH") {
    const min = cmToUnit(f.minValue ?? 0, unit);
    return f.maxValue != null ? `Allowed ${min}–${cmToUnit(f.maxValue, unit)} ${unitSymbol(unit)}` : undefined;
  }
  if (f.dataType === "NUMBER" && f.maxValue != null) return `Allowed ${f.minValue ?? 0}–${f.maxValue}`;
  return undefined;
}

/** Client-side checks mirroring the server; errors are keyed "values.<fieldKey>", or "values.values" when empty. */
export function validateDraft(fields: TemplateField[], draft: Draft, unit: LengthUnit): Record<string, string> {
  const e: Record<string, string> = {};
  let filled = 0;
  for (const f of fields) {
    const raw = (draft[f.fieldKey] ?? "").trim();
    const key = `values.${f.fieldKey}`;
    if (!raw) {
      if (f.required) e[key] = "This field is required.";
      continue;
    }
    filled++;
    if (f.dataType === "LENGTH" || f.dataType === "NUMBER") {
      if (!/^\d+(\.\d+)?$/.test(raw)) e[key] = "Enter a number.";
      else if (!NUMBER_RE.test(raw)) e[key] = "Use at most 2 decimal places.";
      else {
        const n = Number(raw);
        const compare = f.dataType === "LENGTH" ? toCm(n, unit) : n;
        const zeroAllowed = f.minValue === 0;
        if (
          (f.dataType === "LENGTH" && n === 0 && !zeroAllowed) ||
          (f.minValue != null && compare < f.minValue - 1e-9) ||
          (f.maxValue != null && compare > f.maxValue + 1e-9)
        ) {
          e[key] = rangeText(f, unit) ?? "Value is outside the allowed range.";
        }
      }
    } else if (f.dataType === "TEXT" && raw.length > 500) {
      e[key] = "This text is too long.";
    }
  }
  if (filled === 0 && !Object.keys(e).length) e["values.values"] = "Enter at least one measurement.";
  return e;
}

/** Values to send: numbers stay decimal strings so the server receives exactly the digits typed. */
export function draftToValues(fields: TemplateField[], draft: Draft): Record<string, MeasurementInputValue> {
  const values: Record<string, MeasurementInputValue> = {};
  for (const f of fields) {
    const raw = (draft[f.fieldKey] ?? "").trim();
    if (!raw) continue;
    values[f.fieldKey] = f.dataType === "BOOLEAN" ? raw === "true" : raw;
  }
  return values;
}
