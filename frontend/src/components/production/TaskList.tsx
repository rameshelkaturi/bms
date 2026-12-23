"use client";

import Link from "next/link";
import { useState } from "react";
import { formatDate, formatDateTime } from "@/lib/format";
import type { ProductionTask, TaskStatus } from "@/lib/types";
import { TASK_ACTION_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Badge } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ItemStatusBadge, PriorityBadge } from "@/components/orders/StatusBadges";
import { TaskStatusBadge } from "./Badges";
import { AssignTaskDialog, EditTaskDialog, TaskStatusDialog } from "./TaskDialogs";

type DialogState = { kind: "status"; task: ProductionTask; target: TaskStatus } | { kind: "assign" | "edit"; task: ProductionTask };

/**
 * Tasks with their garment, tailor and due date, plus the actions the user may take.
 * {@code garmentLink}: "order" links to the garment page (staff who may see orders), "job" to the tailor's job view.
 */
export function TaskList({
  tasks,
  canManage,
  garmentLink,
  showGarment = true,
}: {
  tasks: ProductionTask[];
  canManage: boolean;
  garmentLink?: "order" | "job";
  showGarment?: boolean;
}) {
  const [dialog, setDialog] = useState<DialogState>();
  const close = () => setDialog(undefined);

  return (
    <>
      <ul className="divide-y divide-champagne-100" data-testid="task-list">
        {tasks.map((t) => {
          const g = t.garment;
          const href = garmentLink === "order" ? `/orders/${g.orderId}/items/${g.itemId}` : garmentLink === "job" ? `/my-work/${t.id}` : undefined;
          const open = t.status === "PENDING" || t.status === "IN_PROGRESS" || t.status === "ON_HOLD";
          return (
            <li key={t.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-start sm:justify-between" data-testid={`task-${t.id}`}>
              <div className="min-w-0 space-y-1 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-charcoal-900">{TASK_TYPE_LABELS[t.type]}</span>
                  <TaskStatusBadge status={t.status} />
                  {t.overdue && <Badge tone="danger">Overdue</Badge>}
                  {showGarment && <PriorityBadge priority={g.priority} />}
                </p>
                {showGarment && (
                  <p className="text-charcoal-700">
                    {href ? (
                      <Link href={href} className="font-mono text-wine-800 hover:underline">
                        {g.garmentCode}
                      </Link>
                    ) : (
                      <span className="font-mono">{g.garmentCode}</span>
                    )}
                    {` · ${g.garmentTypeName} × ${g.quantity} · ${g.customerName ?? g.customerCode}`}
                    <span className="ml-2 inline-block align-middle">
                      <ItemStatusBadge status={g.status} />
                    </span>
                  </p>
                )}
                <p className="text-xs text-charcoal-500">
                  {[
                    t.assigneeName ? `Tailor: ${t.assigneeName}` : "Not assigned",
                    `Due ${formatDate(t.dueDate)}`,
                    t.startedAt ? `Started ${formatDateTime(t.startedAt)}` : undefined,
                    t.completedAt ? `Finished ${formatDateTime(t.completedAt)}` : undefined,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {t.instructions && <p className="whitespace-pre-line text-charcoal-600">{t.instructions}</p>}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                {t.nextStatuses.map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={s === "IN_PROGRESS" || s === "DONE" ? "primary" : s === "CANCELLED" ? "ghost" : "secondary"}
                    onClick={() => setDialog({ kind: "status", task: t, target: s })}
                  >
                    {TASK_ACTION_LABELS[s]}
                  </Button>
                ))}
                {canManage && open && (
                  <>
                    <Button size="sm" variant="secondary" onClick={() => setDialog({ kind: "assign", task: t })}>
                      {t.assigneeId ? "Reassign" : "Assign"}
                    </Button>
                    <Button size="sm" variant="ghost" icon="edit" onClick={() => setDialog({ kind: "edit", task: t })}>
                      Edit
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {dialog?.kind === "status" && <TaskStatusDialog task={dialog.task} target={dialog.target} onClose={close} />}
      {dialog?.kind === "assign" && <AssignTaskDialog task={dialog.task} onClose={close} />}
      {dialog?.kind === "edit" && <EditTaskDialog task={dialog.task} onClose={close} />}
    </>
  );
}
