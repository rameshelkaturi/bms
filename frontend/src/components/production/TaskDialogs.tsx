"use client";

import { useState } from "react";
import { useAssignTaskMutation, useChangeTaskStatusMutation, useCreateTaskMutation, useUpdateTaskMutation } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import type { ProductionTask, TaskStatus, TaskType } from "@/lib/types";
import { TASK_ACTION_LABELS, TASK_STATUS_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { AssigneeSelect } from "./AssigneeSelect";

/** Plans a new task for a garment (FR-014). */
export function CreateTaskDialog({
  orderItemId,
  garmentCode,
  types,
  defaultDue,
  onClose,
}: {
  orderItemId: number;
  garmentCode: string;
  types: TaskType[];
  defaultDue?: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [form, setForm] = useState({ type: types[0] ?? "CUTTING", assignee: "", dueDate: defaultDue ?? "", instructions: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [create, { isLoading }] = useCreateTaskMutation();

  const submit = async () => {
    setErrors({});
    setError(undefined);
    try {
      await create({
        orderItemId,
        type: form.type as TaskType,
        assigneeId: form.assignee ? Number(form.assignee) : undefined,
        dueDate: form.dueDate || undefined,
        instructions: form.instructions.trim() || undefined,
      }).unwrap();
      toast.success(`${TASK_TYPE_LABELS[form.type as TaskType]} task added for ${garmentCode}.`);
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Add production task"
      description={garmentCode}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Add task
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <SelectField id="task-type" label="Work" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as TaskType })} required>
          {types.map((t) => (
            <option key={t} value={t}>
              {TASK_TYPE_LABELS[t]}
            </option>
          ))}
        </SelectField>
        <AssigneeSelect id="task-assignee" value={form.assignee} onChange={(v) => setForm({ ...form, assignee: v })} error={errors.assigneeId} />
        <TextField id="task-due" type="date" label="Due date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} error={errors.dueDate} />
        <TextAreaField id="task-instructions" label="Instructions" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} maxLength={2000} />
      </div>
    </Dialog>
  );
}

export function AssignTaskDialog({ task, onClose }: { task: ProductionTask; onClose: () => void }) {
  const toast = useToast();
  const [assignee, setAssignee] = useState(task.assigneeId ? String(task.assigneeId) : "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const [assign, { isLoading }] = useAssignTaskMutation();
  const [baseVersion] = useState(task.rowVersion);

  const submit = async () => {
    setError(undefined);
    try {
      await assign({ id: task.id, body: { assigneeId: assignee ? Number(assignee) : null, note: note.trim() || undefined, rowVersion: baseVersion } }).unwrap();
      toast.success(assignee ? "Task assigned." : "Tailor removed from the task.");
      onClose();
    } catch (err) {
      setError(fieldErrors(err).assigneeId ?? errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={task.assigneeId ? "Reassign task" : "Assign task"}
      description={`${TASK_TYPE_LABELS[task.type]} · ${task.garment.garmentCode}`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <AssigneeSelect id="assign-to" value={assignee} onChange={setAssignee} emptyLabel="Nobody yet" />
        <TextAreaField id="assign-note" label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} />
      </div>
    </Dialog>
  );
}

export function EditTaskDialog({ task, onClose }: { task: ProductionTask; onClose: () => void }) {
  const toast = useToast();
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [instructions, setInstructions] = useState(task.instructions ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [update, { isLoading }] = useUpdateTaskMutation();
  const [baseVersion] = useState(task.rowVersion);

  const submit = async () => {
    setErrors({});
    setError(undefined);
    try {
      await update({ id: task.id, body: { dueDate: dueDate || undefined, instructions: instructions.trim() || undefined, rowVersion: baseVersion } }).unwrap();
      toast.success("Task updated.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title="Edit task"
      description={`${TASK_TYPE_LABELS[task.type]} · ${task.garment.garmentCode}`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField id="edit-task-due" type="date" label="Due date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} error={errors.dueDate} />
        <TextAreaField id="edit-task-instructions" label="Instructions" value={instructions} onChange={(e) => setInstructions(e.target.value)} maxLength={2000} />
      </div>
    </Dialog>
  );
}

/** Moves a task to its next status; holding and cancelling need a reason. */
export function TaskStatusDialog({ task, target, onClose }: { task: ProductionTask; target: TaskStatus; onClose: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const [error, setError] = useState<string>();
  const [change, { isLoading }] = useChangeTaskStatusMutation();
  const [baseVersion] = useState(task.rowVersion);
  const needsNote = target === "ON_HOLD" || target === "CANCELLED";

  const submit = async () => {
    if (needsNote && !note.trim()) {
      setNoteError(target === "ON_HOLD" ? "Say what is holding up the work." : "Give a reason for cancelling the task.");
      return;
    }
    setError(undefined);
    try {
      await change({ id: task.id, body: { status: target, note: note.trim() || undefined, rowVersion: baseVersion } }).unwrap();
      toast.success(`${TASK_TYPE_LABELS[task.type]} task: ${TASK_STATUS_LABELS[target].toLowerCase()}.`);
      onClose();
    } catch (err) {
      setError(fieldErrors(err).note ?? errorMessage(err));
    }
  };

  return (
    <ConfirmDialog
      open
      title={TASK_ACTION_LABELS[target]}
      message={`${TASK_TYPE_LABELS[task.type]} · ${task.garment.garmentCode} · ${task.garment.garmentTypeName}`}
      confirmLabel={TASK_ACTION_LABELS[target]}
      danger={target === "CANCELLED"}
      loading={isLoading}
      onConfirm={submit}
      onClose={onClose}
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        {target === "IN_PROGRESS" && task.status === "PENDING" && task.type !== "FINISHING" && task.garment.status !== task.type && (
          <p className="text-sm text-charcoal-500">{`The garment moves to ${TASK_TYPE_LABELS[task.type].toLowerCase()} when work starts.`}</p>
        )}
        <TextAreaField
          id="task-status-note"
          label={target === "ON_HOLD" ? "What is holding up the work?" : target === "CANCELLED" ? "Reason" : "Note"}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={500}
          rows={2}
          error={noteError}
          required={needsNote}
        />
      </div>
    </ConfirmDialog>
  );
}
