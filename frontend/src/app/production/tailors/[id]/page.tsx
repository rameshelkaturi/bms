"use client";

import { useParams } from "next/navigation";
import { useTailorWorkloadQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatNumber } from "@/lib/format";
import { ROLE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { TaskList } from "@/components/production/TaskList";

export default function TailorWorkloadPage() {
  const params = useParams<{ id: string }>();
  const staffId = Number(params.id);
  const canView = useCan("PRODUCTION_VIEW");
  const canManage = useCan("PRODUCTION_MANAGE");
  const canOpenOrders = useCan("ORDER_VIEW");
  const { data, error, isLoading, refetch } = useTailorWorkloadQuery(staffId, { skip: !canView || !Number.isFinite(staffId) });

  if (!canView) {
    return (
      <>
        <PageHeader title="Tailor workload" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <>
        <PageHeader title="Tailor workload" crumbs={[{ label: "Tailors & workload", href: "/production/tailors" }]} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const s = data.summary;
  const stats = [
    { label: "Open", value: s.open },
    { label: "In progress", value: s.inProgress },
    { label: "On hold", value: s.onHold },
    { label: "Overdue", value: s.overdue },
    { label: "Done in 7 days", value: s.completedLast7Days },
  ];
  const link = canOpenOrders ? "order" : undefined;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Tailors & workload", href: "/production/tailors" }, { label: s.fullName }]}
        title={s.fullName}
        description={`${ROLE_LABELS[s.role] ?? s.role}${s.averageHoursToComplete != null ? ` · about ${formatNumber(s.averageHoursToComplete, 1)} hours per task (30 days)` : ""}`}
      />
      <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {stats.map((x) => (
          <div key={x.label} className="rounded-xl border border-champagne-200 bg-white px-4 py-3 shadow-card">
            <dt className="text-xs text-charcoal-500">{x.label}</dt>
            <dd className="font-display text-2xl text-charcoal-900">{x.value}</dd>
          </div>
        ))}
      </dl>
      <div className="space-y-6">
        <Card title="Open work">
          {data.openTasks.length === 0 ? <EmptyState icon="check" title="Nothing assigned right now" /> : <TaskList tasks={data.openTasks} canManage={canManage} garmentLink={link} />}
        </Card>
        <Card title="Recently finished">
          {data.recentlyCompleted.length === 0 ? <EmptyState icon="history" title="No finished tasks yet" /> : <TaskList tasks={data.recentlyCompleted} canManage={false} garmentLink={link} />}
        </Card>
      </div>
    </>
  );
}
