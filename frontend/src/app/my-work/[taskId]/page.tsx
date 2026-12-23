"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { jobAttachmentUrl, useJobQuery, useTemplateQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatDateTime } from "@/lib/format";
import type { LengthUnit, TaskStatus } from "@/lib/types";
import { PRIORITY_LABELS, TASK_ACTION_LABELS, TASK_EVENT_LABELS, TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Alert, Badge, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Field";
import { displayValue } from "@/components/measurements/display";
import { DesignSummary } from "@/components/orders/DesignFields";
import { ItemStatusBadge } from "@/components/orders/StatusBadges";
import { TaskStatusBadge } from "@/components/production/Badges";
import { TaskStatusDialog } from "@/components/production/TaskDialogs";

/** A tailor's job view: what to make, read-only measurements and reference photos — never prices. */
export default function JobPage() {
  const params = useParams<{ taskId: string }>();
  const taskId = Number(params.taskId);
  const allowed = useCan("PRODUCTION_OWN_WORK");
  const { data, error, isLoading, refetch } = useJobQuery(taskId, { skip: !allowed || !Number.isFinite(taskId) });
  const { data: template } = useTemplateQuery({ garmentTypeId: data?.task.garment.garmentTypeId ?? 0 }, { skip: !data });
  const [unit, setUnit] = useState<LengthUnit>();
  const [target, setTarget] = useState<TaskStatus>();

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
  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <>
        <PageHeader title="Job" crumbs={[{ label: "My work", href: "/my-work" }]} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const { task, measurement } = data;
  const g = task.garment;
  const displayUnit = unit ?? measurement?.unit ?? "IN";
  const images = data.references.filter((a) => a.contentType.startsWith("image/"));
  const files = data.references.filter((a) => !a.contentType.startsWith("image/"));

  return (
    <>
      <PageHeader
        crumbs={[{ label: "My work", href: "/my-work" }, { label: g.garmentCode }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {`${TASK_TYPE_LABELS[task.type]} · ${g.garmentTypeName} × ${g.quantity}`}
            <TaskStatusBadge status={task.status} />
            {task.overdue && <Badge tone="danger">Overdue</Badge>}
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            <span className="font-mono">{g.garmentCode}</span>
            <span>{`Customer ${g.customerName ?? g.customerCode}`}</span>
            <span>{`Due ${formatDate(task.dueDate ?? g.dueDate)}`}</span>
          </span>
        }
        actions={task.nextStatuses.map((s) => (
          <Button key={s} variant={s === "ON_HOLD" ? "secondary" : "primary"} onClick={() => setTarget(s)}>
            {TASK_ACTION_LABELS[s]}
          </Button>
        ))}
      />

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          {(task.instructions || data.alteration) && (
            <Card title="Work instructions">
              <div className="space-y-3 p-5 text-sm">
                {task.instructions && <p className="whitespace-pre-line text-charcoal-800">{task.instructions}</p>}
                {data.alteration && (
                  <Alert tone="warning">
                    <p className="font-medium">{`Alteration ${data.alteration.alterationNo}: ${data.alteration.reason}`}</p>
                    {data.alteration.instructions && <p>{data.alteration.instructions}</p>}
                  </Alert>
                )}
              </div>
            </Card>
          )}

          <Card
            title="Measurements"
            actions={
              measurement && (
                <SegmentedControl
                  label="Display unit"
                  value={displayUnit}
                  onChange={setUnit}
                  options={[
                    { value: "IN", label: "Inches" },
                    { value: "CM", label: "Centimetres" },
                  ]}
                />
              )
            }
          >
            {measurement ? (
              <>
                <dl className="grid grid-cols-2 gap-px bg-champagne-100 sm:grid-cols-3" data-testid="job-measurements">
                  {measurement.values.map((v) => (
                    <div key={v.fieldKey} className="bg-white px-5 py-3">
                      <dt className="text-xs text-charcoal-500">{v.label}</dt>
                      <dd className="mt-0.5 text-lg font-medium tabular-nums text-charcoal-900">
                        {displayValue(v, displayUnit, template?.fields.find((f) => f.fieldKey === v.fieldKey)?.choices)}
                      </dd>
                    </div>
                  ))}
                </dl>
                {measurement.notes && <p className="border-t border-champagne-100 px-5 py-3 text-sm text-charcoal-700">{measurement.notes}</p>}
              </>
            ) : (
              <EmptyState icon="ruler" title={data.measurementsNotRequired ? "Measurements not required" : "No measurements recorded"} />
            )}
          </Card>

          <Card title="Design">
            <div className="p-5">
              <DesignSummary design={data.design} />
            </div>
          </Card>

          {data.references.length > 0 && (
            <Card title="Reference photos">
              <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
                {images.map((a) => (
                  <a key={a.id} href={jobAttachmentUrl(task.id, a.id)} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={jobAttachmentUrl(task.id, a.id)} alt={a.caption ?? a.fileName} className="h-40 w-full rounded border border-champagne-200 object-cover" />
                  </a>
                ))}
              </div>
              {files.length > 0 && (
                <ul className="border-t border-champagne-100 px-5 py-3 text-sm">
                  {files.map((a) => (
                    <li key={a.id}>
                      <a href={jobAttachmentUrl(task.id, a.id)} className="text-wine-700 hover:underline">
                        {a.caption ?? a.fileName}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Job">
            <div className="p-5">
              <DescriptionList
                items={[
                  { label: "Garment status", value: <ItemStatusBadge status={g.status} /> },
                  { label: "Priority", value: PRIORITY_LABELS[g.priority] },
                  { label: "Task due", value: formatDate(task.dueDate) },
                  { label: "Garment due", value: formatDate(g.dueDate) },
                  { label: "Started", value: task.startedAt ? formatDateTime(task.startedAt) : "Not yet" },
                  { label: "Finished", value: task.completedAt ? formatDateTime(task.completedAt) : "—" },
                ]}
              />
            </div>
          </Card>
          <Card title="History">
            <ol className="space-y-3 px-5 py-5 text-sm">
              {data.history.map((e) => (
                <li key={e.id}>
                  <p className="font-medium text-charcoal-800">
                    {e.type === "STATUS_CHANGED" && e.toStatus ? TASK_STATUS_LABELS[e.toStatus] : TASK_EVENT_LABELS[e.type]}
                    {e.toAssigneeName && e.type === "ASSIGNED" ? ` to ${e.toAssigneeName}` : ""}
                  </p>
                  {e.note && <p className="text-charcoal-600">{e.note}</p>}
                  <p className="text-xs text-charcoal-400">{`${e.actorName} · ${formatDateTime(e.occurredAt)}`}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      {target && <TaskStatusDialog task={task} target={target} onClose={() => setTarget(undefined)} />}
    </>
  );
}
