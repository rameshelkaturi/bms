import type { OrderItem, SnapshotSummary } from "@/lib/types";

/** Short description of where a garment's measurements came from. */
export function snapshotText(s: SnapshotSummary | undefined, notRequired = false): string {
  if (!s) return notRequired ? "Not required" : "Not added yet";
  if (s.source === "PROFILE_VERSION") return `${s.profileLabel ?? "Saved profile"} · V${s.versionNo}`;
  return s.profileId ? `Adjusted for this order (from ${s.profileLabel} V${s.versionNo})` : "Recorded for this order only";
}

export function itemMeasurementText(item: OrderItem): string {
  return snapshotText(item.measurement, item.measurementsNotRequired);
}

export function needsMeasurements(item: OrderItem): boolean {
  return !item.measurement && !item.measurementsNotRequired && item.status !== "CANCELLED";
}
