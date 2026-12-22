import { cmToUnit, formatNumber, lengthIn, unitSymbol } from "@/lib/format";
import type { Choice, LengthUnit, MeasurementValue } from "@/lib/types";

/** Human-readable value in the chosen display unit; lengths are converted from the exact stored centimetres. */
export function displayValue(value: MeasurementValue | undefined, unit: LengthUnit, choices?: Choice[]): string {
  if (!value) return "—";
  switch (value.dataType) {
    case "LENGTH": {
      const n = lengthIn(value, unit);
      return n == null ? "—" : `${formatNumber(n)} ${unitSymbol(unit)}`;
    }
    case "NUMBER":
      return value.numberValue == null ? "—" : formatNumber(value.numberValue);
    case "BOOLEAN":
      return value.booleanValue == null ? "—" : value.booleanValue ? "Yes" : "No";
    case "CHOICE": {
      const choice = choices?.find((c) => c.value === value.textValue);
      return choice ? choice.label : (value.textValue ?? "—");
    }
    default:
      return value.textValue ?? "—";
  }
}

export function displayDelta(deltaCm: number | undefined, unit: LengthUnit): string | undefined {
  if (deltaCm == null || deltaCm === 0) return undefined;
  const n = cmToUnit(deltaCm, unit);
  if (n === 0) return undefined;
  return `${n > 0 ? "+" : "−"}${formatNumber(Math.abs(n))} ${unitSymbol(unit)}`;
}
