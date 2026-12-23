"use client";

import { useWorkloadQuery } from "@/lib/api";
import { SelectField } from "@/components/ui/Field";

/** Picks a staff member who takes tailoring work, showing their current load. */
export function AssigneeSelect({
  id,
  label = "Assign to",
  value,
  onChange,
  emptyLabel = "Assign later",
  error,
  hint,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  emptyLabel?: string;
  error?: string;
  hint?: string;
}) {
  const { data, isLoading } = useWorkloadQuery();
  return (
    <SelectField id={id} label={label} value={value} onChange={(e) => onChange(e.target.value)} error={error} hint={hint} disabled={isLoading}>
      <option value="">{emptyLabel}</option>
      {data?.map((w) => (
        <option key={w.staffId} value={w.staffId}>
          {`${w.fullName} — ${w.open} open${w.overdue ? `, ${w.overdue} overdue` : ""}`}
        </option>
      ))}
    </SelectField>
  );
}
