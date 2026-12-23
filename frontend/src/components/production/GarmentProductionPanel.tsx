"use client";

import { useState } from "react";
import { useGarmentProductionQuery } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import type { Order, OrderItem, Trial } from "@/lib/types";
import { ALTERATION_SOURCE_LABELS, TASK_EVENT_LABELS, TASK_STATUS_LABELS, TASK_TYPE_LABELS, TRIAL_OUTCOME_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { AlterationStatusBadge, QcResultBadge, TrialStatusBadge } from "./Badges";
import { AlterationDialog, CancelTrialDialog, QualityCheckDialog, TrialDialog, TrialResultDialog } from "./GarmentDialogs";
import { CreateTaskDialog } from "./TaskDialogs";
import { TaskList } from "./TaskList";

const ACTIVE = new Set(["CONFIRMED", "IN_PROGRESS", "READY"]);
const BEING_MADE = new Set(["RECEIVED", "CUTTING", "STITCHING", "EMBROIDERY", "TRIAL", "ALTERATION", "QUALITY_CHECK"]);

type DialogState =
  | { kind: "task" | "schedule" | "alteration" | "qc" }
  | { kind: "reschedule" | "result" | "cancelTrial"; trial: Trial };

/** Tasks, trials, alterations and quality checks for one garment (UX-09, FR-013..FR-017). */
export function GarmentProductionPanel({ order, item, canManage }: { order: Order; item: OrderItem; canManage: boolean }) {
  const { data, error, isLoading, refetch } = useGarmentProductionQuery({ orderId: order.id, itemId: item.id });
  const [dialog, setDialog] = useState<DialogState>();
  const close = () => setDialog(undefined);
  const active = canManage && ACTIVE.has(order.status);
  const garment = { orderId: order.id, item };

  if (isLoading) return <Card title="Production"><LoadingState /></Card>;
  if (error || !data) {
    return (
      <Card title="Production">
        <ErrorState error={error} onRetry={refetch} />
      </Card>
    );
  }

  const scheduled = data.trials.find((t) => t.status === "SCHEDULED");
  const canSchedule = active && !scheduled && BEING_MADE.has(item.status);
  const canAlter = active && (item.status === "TRIAL" || item.status === "QUALITY_CHECK" || item.status === "READY");
  const canInspect = active && item.status === "QUALITY_CHECK";

  return (
    <>
      <Card
        title="Production tasks"
        actions={
          active &&
          data.plannableTypes.length > 0 && (
            <Button size="sm" icon="plus" onClick={() => setDialog({ kind: "task" })}>
              Add task
            </Button>
          )
        }
      >
        {data.tasks.length === 0 ? (
          <EmptyState icon="scissors" title="No tasks yet" message="Add cutting, stitching or other work and assign it to a tailor." />
        ) : (
          <TaskList tasks={data.tasks} canManage={canManage} showGarment={false} />
        )}
        {data.events.length > 0 && (
          <details className="border-t border-champagne-100 px-5 py-3 text-sm">
            <summary className="cursor-pointer text-charcoal-600">{`Task history (${data.events.length})`}</summary>
            <ol className="mt-2 space-y-1.5 text-xs text-charcoal-600">
              {data.events.map((e) => (
                <li key={e.id}>
                  <span className="font-medium text-charcoal-800">{`${TASK_TYPE_LABELS[e.taskType]}: ${TASK_EVENT_LABELS[e.type]}`}</span>
                  {e.toStatus && e.type === "STATUS_CHANGED" && ` → ${TASK_STATUS_LABELS[e.toStatus]}`}
                  {(e.type === "ASSIGNED" || e.type === "UNASSIGNED") && ` ${e.fromAssigneeName ? `from ${e.fromAssigneeName} ` : ""}${e.toAssigneeName ? `to ${e.toAssigneeName}` : ""}`}
                  {e.note && ` — ${e.note}`}
                  <span className="text-charcoal-400">{` · ${e.actorName} · ${formatDateTime(e.occurredAt)}`}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </Card>

      <Card
        title="Trials"
        actions={
          canSchedule && (
            <Button size="sm" variant="secondary" icon="calendar" onClick={() => setDialog({ kind: "schedule" })}>
              Schedule trial
            </Button>
          )
        }
      >
        {data.trials.length === 0 ? (
          <EmptyState icon="calendar" title="No trials" message="Book a fitting with the customer when the garment is stitched." />
        ) : (
          <ul className="divide-y divide-champagne-100">
            {data.trials.map((t) => (
              <li key={t.id} className="flex flex-col gap-2 px-5 py-3 text-sm sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{`Trial ${t.trialNo} · ${formatDateTime(t.scheduledAt)}`}</span>
                    <TrialStatusBadge status={t.status} />
                  </p>
                  {t.outcome && <p className="text-charcoal-700">{TRIAL_OUTCOME_LABELS[t.outcome]}</p>}
                  {t.feedback && <p className="text-charcoal-600">{t.feedback}</p>}
                  {t.notes && <p className="text-xs text-charcoal-500">{t.notes}</p>}
                  {t.cancellationReason && <p className="text-xs text-charcoal-500">{`Cancelled: ${t.cancellationReason}`}</p>}
                  {t.recordedByName && <p className="text-xs text-charcoal-400">{`Recorded by ${t.recordedByName} on ${formatDateTime(t.recordedAt)}`}</p>}
                </div>
                {active && t.status === "SCHEDULED" && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {item.status === "TRIAL" && (
                      <Button size="sm" onClick={() => setDialog({ kind: "result", trial: t })}>
                        Record result
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "reschedule", trial: t })}>
                      Reschedule
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setDialog({ kind: "cancelTrial", trial: t })}>
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Alterations"
        actions={
          canAlter && (
            <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "alteration" })}>
              Request alteration
            </Button>
          )
        }
      >
        {data.alterations.length === 0 ? (
          <EmptyState icon="edit" title="No alterations" />
        ) : (
          <ul className="divide-y divide-champagne-100">
            {data.alterations.map((a) => (
              <li key={a.id} className="space-y-0.5 px-5 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{`Alteration ${a.alterationNo}`}</span>
                  <AlterationStatusBadge status={a.status} />
                  <span className="text-xs text-charcoal-500">{ALTERATION_SOURCE_LABELS[a.source]}</span>
                </p>
                <p className="text-charcoal-700">{a.reason}</p>
                {a.instructions && <p className="text-charcoal-600">{a.instructions}</p>}
                <p className="text-xs text-charcoal-500">
                  {[
                    a.dueDate ? `Due ${formatDate(a.dueDate)}` : undefined,
                    a.assigneeName ? `Tailor: ${a.assigneeName}` : undefined,
                    a.taskStatus ? `Task ${TASK_STATUS_LABELS[a.taskStatus].toLowerCase()}` : undefined,
                    `Requested by ${a.createdByName} on ${formatDateTime(a.createdAt)}`,
                    a.closedAt ? `Closed ${formatDateTime(a.closedAt)}` : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Quality checks"
        actions={
          canInspect && (
            <Button size="sm" icon="check" onClick={() => setDialog({ kind: "qc" })}>
              Record quality check
            </Button>
          )
        }
      >
        {data.qualityChecks.length === 0 ? (
          <EmptyState icon="check" title="No quality checks yet" />
        ) : (
          <ul className="divide-y divide-champagne-100">
            {data.qualityChecks.map((q) => (
              <li key={q.id} className="space-y-1 px-5 py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{`Check ${q.checkNo}`}</span>
                  <QcResultBadge result={q.result} />
                  <span className="text-xs text-charcoal-500">{`${q.reviewerName} · ${formatDateTime(q.checkedAt)}`}</span>
                </p>
                {q.checklist.length > 0 && (
                  <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-charcoal-600">
                    {q.checklist.map((c) => (
                      <li key={c.label}>{`${c.passed ? "✓" : "✗"} ${c.label}`}</li>
                    ))}
                  </ul>
                )}
                {q.defects && <p className="text-danger-700">{q.defects}</p>}
                {q.notes && <p className="text-charcoal-600">{q.notes}</p>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {dialog?.kind === "task" && (
        <CreateTaskDialog orderItemId={item.id} garmentCode={item.garmentCode} types={data.plannableTypes} defaultDue={item.dueDate} onClose={close} />
      )}
      {dialog?.kind === "schedule" && <TrialDialog garment={garment} onClose={close} />}
      {dialog?.kind === "reschedule" && <TrialDialog garment={garment} trial={dialog.trial} onClose={close} />}
      {dialog?.kind === "cancelTrial" && <CancelTrialDialog garment={garment} trial={dialog.trial} onClose={close} />}
      {dialog?.kind === "result" && <TrialResultDialog garment={garment} trial={dialog.trial} onClose={close} />}
      {dialog?.kind === "alteration" && <AlterationDialog garment={garment} onClose={close} />}
      {dialog?.kind === "qc" && <QualityCheckDialog garment={garment} onClose={close} />}
    </>
  );
}
