"use client";

import Link from "next/link";
import { useState } from "react";
import { useProductionTrialsQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { addDaysIso, formatDate, formatTime, isoDateInZone, todayIso } from "@/lib/format";
import type { Trial, TrialStatus } from "@/lib/types";
import { TRIAL_OUTCOME_LABELS, TRIAL_STATUS_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { SegmentedControl, SelectField } from "@/components/ui/Field";
import { ItemStatusBadge } from "@/components/orders/StatusBadges";
import { TrialStatusBadge } from "@/components/production/Badges";

type Span = "7" | "30";

/** Trial calendar (UX-12): appointments grouped by day for a week or a month. */
export default function TrialsPage() {
  const canView = useCan("PRODUCTION_VIEW");
  const canOpenOrders = useCan("ORDER_VIEW");
  const [start, setStart] = useState(todayIso());
  const [span, setSpan] = useState<Span>("7");
  const [status, setStatus] = useState<TrialStatus | "">("");
  const days = Number(span);
  const end = addDaysIso(start, days - 1);
  const { data, error, isLoading, isFetching, refetch } = useProductionTrialsQuery({ from: start, to: end, status }, { skip: !canView });

  if (!canView) {
    return (
      <>
        <PageHeader title="Trials" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const byDay = new Map<string, Trial[]>();
  for (const t of data ?? []) {
    const day = isoDateInZone(t.scheduledAt);
    byDay.set(day, [...(byDay.get(day) ?? []), t]);
  }

  return (
    <>
      <PageHeader title="Trials" description="Customer fittings booked for garments. Record results from the garment's page." />
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-champagne-100 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" icon="chevronLeft" onClick={() => setStart(addDaysIso(start, -days))}>
              Earlier
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setStart(todayIso())}>
              Today
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setStart(addDaysIso(start, days))}>
              Later
            </Button>
            <span className="text-sm font-medium text-charcoal-700">{`${formatDate(start)} – ${formatDate(end)}`}</span>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <SegmentedControl label="Range" value={span} onChange={setSpan} options={[{ value: "7", label: "Week" }, { value: "30", label: "Month" }]} />
            <SelectField label={<span className="sr-only">Status</span>} value={status} onChange={(e) => setStatus(e.target.value as TrialStatus | "")}>
              <option value="">Scheduled and completed</option>
              {(Object.keys(TRIAL_STATUS_LABELS) as TrialStatus[]).map((s) => (
                <option key={s} value={s}>
                  {TRIAL_STATUS_LABELS[s]}
                </option>
              ))}
            </SelectField>
          </div>
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.length === 0 ? (
          <EmptyState icon="calendar" title="No trials in this period" />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
            {[...byDay.entries()].map(([day, trials]) => (
              <section key={day} aria-label={formatDate(day)}>
                <h2 className={`border-b border-champagne-100 bg-champagne-50/70 px-5 py-2 text-sm font-semibold ${day === todayIso() ? "text-wine-800" : "text-charcoal-700"}`}>
                  {`${formatDate(day)}${day === todayIso() ? " · Today" : ""}`}
                </h2>
                <ul className="divide-y divide-champagne-100">
                  {trials.map((t) => (
                    <li key={t.id} className="flex flex-col gap-1 px-5 py-3 text-sm sm:flex-row sm:items-center sm:gap-4">
                      <span className="w-20 shrink-0 font-medium tabular-nums text-charcoal-900">{formatTime(t.scheduledAt)}</span>
                      <span className="min-w-0 flex-1">
                        {canOpenOrders ? (
                          <Link href={`/orders/${t.garment.orderId}/items/${t.garment.itemId}`} className="font-mono text-wine-800 hover:underline">
                            {t.garment.garmentCode}
                          </Link>
                        ) : (
                          <span className="font-mono">{t.garment.garmentCode}</span>
                        )}
                        {` · ${t.garment.garmentTypeName} · Trial ${t.trialNo} · ${t.garment.customerName ?? t.garment.customerCode}`}
                        {t.notes && <span className="block text-xs text-charcoal-500">{t.notes}</span>}
                        {t.outcome && <span className="block text-xs text-charcoal-600">{`${TRIAL_OUTCOME_LABELS[t.outcome]}${t.feedback ? `: ${t.feedback}` : ""}`}</span>}
                      </span>
                      <span className="flex shrink-0 flex-wrap gap-1">
                        <ItemStatusBadge status={t.garment.status} />
                        <TrialStatusBadge status={t.status} />
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
