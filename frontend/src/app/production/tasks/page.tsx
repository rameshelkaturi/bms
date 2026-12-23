"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useProductionTasksQuery, useWorkloadQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import type { TaskStatus, TaskType } from "@/lib/types";
import { TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { CheckboxField, SelectField } from "@/components/ui/Field";
import { TaskList } from "@/components/production/TaskList";

const STATUSES: (TaskStatus | "OPEN" | "ALL")[] = ["OPEN", "PENDING", "IN_PROGRESS", "ON_HOLD", "DONE", "CANCELLED", "ALL"];

function TasksView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canView = useCan("PRODUCTION_VIEW");
  const canManage = useCan("PRODUCTION_MANAGE");
  const canOpenOrders = useCan("ORDER_VIEW");
  const status = (params.get("status") as TaskStatus | "OPEN" | "ALL" | null) ?? "OPEN";
  const type = (params.get("type") as TaskType | null) ?? "";
  const tailor = params.get("tailor") ?? "";
  const overdue = params.get("overdue") === "true";
  const page = Math.max(0, Number(params.get("page")) || 0);

  const update = (changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || v === "" || (k === "page" && v === 0)) next.delete(k);
      else next.set(k, String(v));
    }
    if (!("page" in changes)) next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { data: tailors } = useWorkloadQuery(undefined, { skip: !canView });
  const { data, error, isLoading, isFetching, refetch } = useProductionTasksQuery(
    {
      status,
      type: type || undefined,
      assigneeId: tailor && tailor !== "none" ? Number(tailor) : undefined,
      unassigned: tailor === "none" || undefined,
      overdue: overdue || undefined,
      page,
      size: 25,
    },
    { skip: !canView },
  );

  if (!canView) {
    return (
      <>
        <PageHeader title="Production tasks" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Production tasks" description="Cutting, stitching, embroidery, alteration and finishing work, and who is doing it." />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 md:grid-cols-4 md:items-end">
          <SelectField label="Status" value={status} onChange={(e) => update({ status: e.target.value === "OPEN" ? undefined : e.target.value })}>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === "OPEN" ? "Open (not finished)" : s === "ALL" ? "All tasks" : TASK_STATUS_LABELS[s]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Work" value={type} onChange={(e) => update({ type: e.target.value })}>
            <option value="">All work</option>
            {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((t) => (
              <option key={t} value={t}>
                {TASK_TYPE_LABELS[t]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Tailor" value={tailor} onChange={(e) => update({ tailor: e.target.value })}>
            <option value="">Everyone</option>
            <option value="none">Not assigned</option>
            {tailors?.map((t) => (
              <option key={t.staffId} value={t.staffId}>
                {t.fullName}
              </option>
            ))}
          </SelectField>
          <CheckboxField label="Overdue only" checked={overdue} onChange={(e) => update({ overdue: e.target.checked ? "true" : undefined })} />
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState icon="scissors" title="No tasks match these filters" message="Add tasks from a garment's page." />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
            <TaskList tasks={data.items} canManage={canManage} garmentLink={canOpenOrders ? "order" : undefined} />
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(p) => update({ page: p })} />
          </div>
        )}
      </Card>
    </>
  );
}

export default function ProductionTasksPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <TasksView />
    </Suspense>
  );
}
