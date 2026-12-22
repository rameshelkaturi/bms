"use client";

import { useCompareQuery } from "@/lib/api";
import { formatDate } from "@/lib/format";
import type { LengthUnit, TemplateField, VersionSummary } from "@/lib/types";
import { Badge, Card, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { SelectField } from "@/components/ui/Field";
import { displayDelta, displayValue } from "./display";

export function CompareView({
  profileId,
  versions,
  from,
  to,
  unit,
  fields,
  onChange,
}: {
  profileId: number;
  versions: VersionSummary[];
  from: number;
  to: number;
  unit: LengthUnit;
  fields: TemplateField[];
  onChange: (from: number, to: number) => void;
}) {
  const same = from === to;
  const { data, error, isFetching, refetch } = useCompareQuery({ profileId, from, to }, { skip: same });
  const choicesFor = (key: string) => fields.find((f) => f.fieldKey === key)?.choices;
  const label = (v: VersionSummary) => `${`V${v.versionNo}`} · ${formatDate(v.effectiveDate)}`;

  return (
    <Card title="Compare versions">
      <div className="grid gap-4 border-b border-champagne-100 p-5 sm:grid-cols-2">
        <SelectField label="From version" value={from} onChange={(e) => onChange(Number(e.target.value), to)}>
          {versions.map((v) => (
            <option key={v.versionNo} value={v.versionNo}>
              {label(v)}
            </option>
          ))}
        </SelectField>
        <SelectField label="To version" value={to} onChange={(e) => onChange(from, Number(e.target.value))}>
          {versions.map((v) => (
            <option key={v.versionNo} value={v.versionNo}>
              {label(v)}
            </option>
          ))}
        </SelectField>
      </div>
      {same ? (
        <p className="px-5 py-8 text-center text-sm text-charcoal-500">Choose two different versions to compare.</p>
      ) : isFetching && !data ? (
        <LoadingState />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{`Comparison of version ${from} and version ${to}`}</caption>
            <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
              <tr>
                <th scope="col" className="px-5 py-3 font-medium">Measurement</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">{`V${data.from.versionNo}`}</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">{`V${data.to.versionNo}`}</th>
                <th scope="col" className="px-5 py-3 text-right font-medium">Change</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-champagne-100">
              {data.rows.map((r) => {
                const delta = displayDelta(r.deltaCm, unit);
                return (
                  <tr key={r.fieldKey} className={r.changed ? "bg-wine-50/40" : ""}>
                    <th scope="row" className="px-5 py-2.5 text-left font-medium text-charcoal-700">
                      {r.label}
                    </th>
                    <td className="px-5 py-2.5 text-right tabular-nums text-charcoal-600">{displayValue(r.from, unit, choicesFor(r.fieldKey))}</td>
                    <td className="px-5 py-2.5 text-right tabular-nums text-charcoal-900">{displayValue(r.to, unit, choicesFor(r.fieldKey))}</td>
                    <td className="px-5 py-2.5 text-right">
                      {delta ? (
                        <span className={`font-medium tabular-nums ${(r.deltaCm ?? 0) > 0 ? "text-wine-700" : "text-success-700"}`}>{delta}</span>
                      ) : r.changed ? (
                        <Badge tone="wine">Changed</Badge>
                      ) : (
                        <span className="text-charcoal-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
