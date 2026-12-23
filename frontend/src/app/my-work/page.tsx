"use client";

import { useState } from "react";
import { useMyWorkQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import type { WorkView } from "@/lib/types";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Tabs } from "@/components/ui/Feedback";
import { TaskList } from "@/components/production/TaskList";

const VIEWS: { value: WorkView; label: string; empty: string }[] = [
  { value: "OPEN", label: "My work", empty: "Nothing is assigned to you right now." },
  { value: "TODAY", label: "Today", empty: "Nothing due today." },
  { value: "OVERDUE", label: "Overdue", empty: "Nothing overdue. Well done!" },
  { value: "COMPLETED", label: "Completed", empty: "No work finished in the last 30 days." },
];

/** Tailor workspace (UX-11): only work assigned to the signed-in tailor (AC-07). */
export default function MyWorkPage() {
  const allowed = useCan("PRODUCTION_OWN_WORK");
  const [view, setView] = useState<WorkView>("OPEN");
  const { data, error, isLoading, isFetching, refetch } = useMyWorkQuery(view, { skip: !allowed });
  const current = VIEWS.find((v) => v.value === view)!;

  if (!allowed) {
    return (
      <>
        <PageHeader title="My work" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="My work" description="Garments assigned to you. Open one to see its design, measurements and reference photos." />
      <Tabs label="Work" tabs={VIEWS.map(({ value, label }) => ({ value, label }))} value={view} onChange={setView} />
      <Card>
        <div role="tabpanel" id={`panel-${view}`} aria-labelledby={`tab-${view}`}>
          {isLoading ? (
            <LoadingState />
          ) : error || !data ? (
            <ErrorState error={error} onRetry={refetch} />
          ) : data.length === 0 ? (
            <EmptyState icon="check" title={current.empty} />
          ) : (
            <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
              <TaskList tasks={data} canManage={false} garmentLink="job" />
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
