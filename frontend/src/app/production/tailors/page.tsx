"use client";

import Link from "next/link";
import { useWorkloadQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";

/** Tailor workloads (FR-014, SRS 2.6): open, in-progress, held and overdue work per tailor. */
export default function TailorsPage() {
  const canView = useCan("PRODUCTION_VIEW");
  const { data, error, isLoading, refetch } = useWorkloadQuery(undefined, { skip: !canView });

  if (!canView) {
    return (
      <>
        <PageHeader title="Tailors & workload" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Tailors & workload" description="Who is working on what. Staff whose role can take tailoring work are listed." />
      <Card>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.length === 0 ? (
          <EmptyState icon="staff" title="Nobody takes tailoring work yet" message="Add staff with the Tailor role, or give a role the 'Take tailoring work' permission." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Tailor workload</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Tailor</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Open</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">In progress</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">On hold</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Due today</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Overdue</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Done (7 days)</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Avg. hours per task</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100 tabular-nums">
                {data.map((w) => (
                  <tr key={w.staffId} className="hover:bg-champagne-50/60">
                    <td className="px-5 py-3">
                      <Link href={`/production/tailors/${w.staffId}`} className="font-medium text-wine-800 hover:underline">
                        {w.fullName}
                      </Link>
                      <span className="block text-xs text-charcoal-400">{ROLE_LABELS[w.role] ?? w.role}</span>
                    </td>
                    <td className="px-3 py-3 text-right font-medium">{w.open}</td>
                    <td className="px-3 py-3 text-right">{w.inProgress}</td>
                    <td className="px-3 py-3 text-right">{w.onHold}</td>
                    <td className="px-3 py-3 text-right">{w.dueToday}</td>
                    <td className={`px-3 py-3 text-right ${w.overdue ? "font-medium text-danger-700" : ""}`}>{w.overdue}</td>
                    <td className="px-3 py-3 text-right">{w.completedLast7Days}</td>
                    <td className="px-5 py-3 text-right">{w.averageHoursToComplete != null ? formatNumber(w.averageHoursToComplete, 1) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
