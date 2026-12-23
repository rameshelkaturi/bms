import type { LengthUnit, MeasurementValue } from "./types";

const ZONE = "Asia/Kolkata";
const LOCALE = "en-IN";
const CM_PER_INCH = 2.54;

export function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  // Plain dates (yyyy-mm-dd) have no time zone; format them as calendar dates.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
  const timeZone = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? "UTC" : ZONE;
  return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric", timeZone }).format(date);
}

export function formatDateTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(LOCALE, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: ZONE,
  }).format(new Date(iso));
}

export function formatNumber(value: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxFractionDigits }).format(value);
}

/** Indian rupees with grouping, e.g. ₹1,25,000.00. */
export function formatMoney(value?: number | null): string {
  if (value == null) return "—";
  return new Intl.NumberFormat(LOCALE, { style: "currency", currency: "INR", minimumFractionDigits: 2 }).format(value);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${formatNumber(bytes / 1024, 0)} KB`;
  return `${formatNumber(bytes / (1024 * 1024), 1)} MB`;
}

/** Today's date in the boutique's time zone as yyyy-mm-dd. */
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
}

/** Time of day in the boutique's time zone, e.g. 4:30 pm. */
export function formatTime(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(LOCALE, { hour: "numeric", minute: "2-digit", timeZone: ZONE }).format(new Date(iso));
}

/** yyyy-mm-dd of an instant in the boutique's time zone. */
export function isoDateInZone(iso: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(iso));
}

/** Value for a datetime-local input (yyyy-mm-ddThh:mm) showing an instant in the boutique's time zone. */
export function toLocalInput(iso: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function cmToUnit(cm: number, unit: LengthUnit): number {
  const value = unit === "IN" ? cm / CM_PER_INCH : cm;
  return Math.round(value * 100) / 100;
}

export function unitSymbol(unit: LengthUnit): string {
  return unit === "IN" ? "in" : "cm";
}

/** Length shown in the requested unit, using the exact normalized centimetre value for conversion. */
export function lengthIn(value: MeasurementValue, unit: LengthUnit): number | undefined {
  if (value.normalizedCm == null) return value.numberValue;
  if (value.unit === unit && value.numberValue != null) return value.numberValue;
  return cmToUnit(value.normalizedCm, unit);
}

export function formatMobile(mobile: string): string {
  return /^\d{10}$/.test(mobile) ? `${mobile.slice(0, 5)} ${mobile.slice(5)}` : mobile;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
