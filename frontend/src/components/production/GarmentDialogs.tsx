"use client";

import { useState } from "react";
import {
  useCancelTrialMutation,
  useCreateAlterationMutation,
  useRecordQualityCheckMutation,
  useRecordTrialResultMutation,
  useRescheduleTrialMutation,
  useScheduleTrialMutation,
} from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { addDaysIso, toLocalInput, todayIso } from "@/lib/format";
import type { AlterationPlan, OrderItem, QcResult, Trial, TrialOutcome } from "@/lib/types";
import { DEFAULT_QC_CHECKLIST, TRIAL_OUTCOME_LABELS } from "@/lib/labels";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SegmentedControl, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { AssigneeSelect } from "./AssigneeSelect";

interface Garment {
  orderId: number;
  item: OrderItem;
}

function Footer({ label, loading, onClose, danger }: { label: string; loading: boolean; onClose: () => void; danger?: boolean }) {
  return (
    <>
      <Button variant="secondary" onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" variant={danger ? "danger" : "primary"} loading={loading}>
        {label}
      </Button>
    </>
  );
}

/** Alteration details: instructions, due date and optionally a tailor (creates an alteration task). */
function AlterationPlanFields({ plan, onChange, errors }: { plan: { instructions: string; dueDate: string; assignee: string }; onChange: (p: { instructions: string; dueDate: string; assignee: string }) => void; errors: Record<string, string> }) {
  return (
    <div className="space-y-4 rounded-lg border border-champagne-200 bg-white p-4">
      <TextAreaField id="alt-instructions" label="Alteration instructions" value={plan.instructions} onChange={(e) => onChange({ ...plan, instructions: e.target.value })} maxLength={2000} rows={2} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField id="alt-due" type="date" label="Alteration due" value={plan.dueDate} onChange={(e) => onChange({ ...plan, dueDate: e.target.value })} error={errors["alteration.dueDate"] ?? errors.dueDate} />
        <AssigneeSelect id="alt-assignee" label="Tailor" value={plan.assignee} onChange={(v) => onChange({ ...plan, assignee: v })} error={errors.assigneeId} hint="Choosing a tailor creates an alteration task." />
      </div>
    </div>
  );
}

function toPlan(p: { instructions: string; dueDate: string; assignee: string }): AlterationPlan | undefined {
  const plan = { instructions: p.instructions.trim() || undefined, dueDate: p.dueDate || undefined, assigneeId: p.assignee ? Number(p.assignee) : undefined };
  return plan.instructions || plan.dueDate || plan.assigneeId ? plan : undefined;
}

const EMPTY_PLAN = { instructions: "", dueDate: "", assignee: "" };

/** Books a trial, or moves an existing one (FR-015). */
export function TrialDialog({ garment, trial, onClose }: { garment: Garment; trial?: Trial; onClose: () => void }) {
  const toast = useToast();
  const [at, setAt] = useState(trial ? toLocalInput(trial.scheduledAt) : `${addDaysIso(todayIso(), 1)}T11:00`);
  const [notes, setNotes] = useState(trial?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [schedule, { isLoading: scheduling }] = useScheduleTrialMutation();
  const [reschedule, { isLoading: moving }] = useRescheduleTrialMutation();
  const [baseVersion] = useState(trial?.rowVersion ?? 0);

  const submit = async () => {
    if (!at) {
      setErrors({ scheduledAt: "Choose the date and time." });
      return;
    }
    setErrors({});
    setError(undefined);
    const body = { scheduledAt: at, notes: notes.trim() || undefined };
    try {
      if (trial) {
        await reschedule({ orderId: garment.orderId, itemId: garment.item.id, trialId: trial.id, body: { ...body, rowVersion: baseVersion } }).unwrap();
        toast.success("Trial moved.");
      } else {
        await schedule({ orderId: garment.orderId, itemId: garment.item.id, body }).unwrap();
        toast.success("Trial scheduled.");
      }
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    }
  };

  return (
    <Dialog open onClose={onClose} title={trial ? `Reschedule trial ${trial.trialNo}` : "Schedule trial"} description={garment.item.garmentCode} onSubmit={submit} footer={<Footer label={trial ? "Save" : "Schedule trial"} loading={scheduling || moving} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextField id="trial-at" type="datetime-local" label="Date and time" value={at} onChange={(e) => setAt(e.target.value)} error={errors.scheduledAt} required />
        <TextAreaField id="trial-notes" label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
      </div>
    </Dialog>
  );
}

export function CancelTrialDialog({ garment, trial, onClose }: { garment: Garment; trial: Trial; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string>();
  const [error, setError] = useState<string>();
  const [cancel, { isLoading }] = useCancelTrialMutation();
  const [baseVersion] = useState(trial.rowVersion);

  const submit = async () => {
    if (!reason.trim()) {
      setReasonError("Give a reason.");
      return;
    }
    try {
      await cancel({ orderId: garment.orderId, itemId: garment.item.id, trialId: trial.id, body: { reason: reason.trim(), rowVersion: baseVersion } }).unwrap();
      toast.success("Trial cancelled.");
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <ConfirmDialog open title={`Cancel trial ${trial.trialNo}`} message={garment.item.garmentCode} confirmLabel="Cancel trial" danger loading={isLoading} onConfirm={submit} onClose={onClose}>
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextAreaField id="trial-cancel-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} error={reasonError} required />
      </div>
    </ConfirmDialog>
  );
}

/** Records the fitting outcome; alterations can be planned with a tailor and a re-trial (WF-05). */
export function TrialResultDialog({ garment, trial, onClose }: { garment: Garment; trial: Trial; onClose: () => void }) {
  const toast = useToast();
  const [outcome, setOutcome] = useState<TrialOutcome>("APPROVED");
  const [feedback, setFeedback] = useState("");
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [retrialAt, setRetrialAt] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [record, { isLoading }] = useRecordTrialResultMutation();
  const [baseVersion] = useState(trial.rowVersion);
  const alteration = outcome === "ALTERATION_NEEDED";

  const submit = async () => {
    if (alteration && !feedback.trim()) {
      setErrors({ feedback: "Describe what needs to change." });
      return;
    }
    setErrors({});
    setError(undefined);
    try {
      await record({
        orderId: garment.orderId,
        itemId: garment.item.id,
        trialId: trial.id,
        body: {
          outcome,
          feedback: feedback.trim() || undefined,
          alteration: alteration ? toPlan(plan) : undefined,
          retrialAt: alteration && retrialAt ? retrialAt : undefined,
          rowVersion: baseVersion,
        },
      }).unwrap();
      toast.success(alteration ? "Alteration recorded." : "Trial approved. The garment is ready for quality check.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    }
  };

  return (
    <Dialog open wide onClose={onClose} title={`Trial ${trial.trialNo} result`} description={garment.item.garmentCode} onSubmit={submit} footer={<Footer label="Save result" loading={isLoading} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        {garment.item.status !== "TRIAL" && <Alert tone="warning">Move the garment to Trial before recording the result.</Alert>}
        <SegmentedControl
          label="Outcome"
          value={outcome}
          onChange={setOutcome}
          options={(Object.keys(TRIAL_OUTCOME_LABELS) as TrialOutcome[]).map((o) => ({ value: o, label: TRIAL_OUTCOME_LABELS[o] }))}
        />
        <TextAreaField id="trial-feedback" label={alteration ? "What needs to change?" : "Customer feedback"} value={feedback} onChange={(e) => setFeedback(e.target.value)} maxLength={2000} rows={3} error={errors.feedback} required={alteration} />
        {alteration && (
          <>
            <AlterationPlanFields plan={plan} onChange={setPlan} errors={errors} />
            <TextField id="retrial-at" type="datetime-local" label="Re-trial (optional)" value={retrialAt} onChange={(e) => setRetrialAt(e.target.value)} error={errors.retrialAt} />
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Requests an alteration after trial, during quality check or for a ready garment (FR-016). */
export function AlterationDialog({ garment, onClose }: { garment: Garment; onClose: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState("");
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [create, { isLoading }] = useCreateAlterationMutation();
  const [baseVersion] = useState(garment.item.rowVersion);

  const submit = async () => {
    if (!reason.trim()) {
      setErrors({ reason: "Describe the alteration needed." });
      return;
    }
    setErrors({});
    setError(undefined);
    const p = toPlan(plan);
    try {
      await create({
        orderId: garment.orderId,
        itemId: garment.item.id,
        body: { reason: reason.trim(), instructions: p?.instructions, dueDate: p?.dueDate, assigneeId: p?.assigneeId, itemRowVersion: baseVersion },
      }).unwrap();
      toast.success("Alteration requested.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setError(errorMessage(err));
    }
  };

  return (
    <Dialog open wide onClose={onClose} title="Request alteration" description={garment.item.garmentCode} onSubmit={submit} footer={<Footer label="Request alteration" loading={isLoading} onClose={onClose} />}>
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextAreaField id="alt-reason" label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} error={errors.reason} required />
        <AlterationPlanFields plan={plan} onChange={setPlan} errors={errors} />
      </div>
    </Dialog>
  );
}

/** Inspection with a checklist (FR-017). Passing marks the garment Ready; failing sends it to Alteration. */
export function QualityCheckDialog({ garment, onClose }: { garment: Garment; onClose: () => void }) {
  const toast = useToast();
  const [checklist, setChecklist] = useState(DEFAULT_QC_CHECKLIST.map((label) => ({ label, passed: true })));
  const [defects, setDefects] = useState("");
  const [notes, setNotes] = useState("");
  const [plan, setPlan] = useState(EMPTY_PLAN);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [record, { isLoading }] = useRecordQualityCheckMutation();
  const [baseVersion] = useState(garment.item.rowVersion);
  const result: QcResult = checklist.every((c) => c.passed) && !defects.trim() ? "PASS" : "FAIL";

  const submit = async () => {
    if (result === "FAIL" && !defects.trim()) {
      setErrors({ defects: "Describe the defects found." });
      return;
    }
    setErrors({});
    setError(undefined);
    try {
      await record({
        orderId: garment.orderId,
        itemId: garment.item.id,
        body: { result, checklist, defects: defects.trim() || undefined, notes: notes.trim() || undefined, alteration: result === "FAIL" ? toPlan(plan) : undefined, itemRowVersion: baseVersion },
      }).unwrap();
      toast.success(result === "PASS" ? `${garment.item.garmentCode} passed quality check and is ready.` : "Quality check failed. The garment is in alteration.");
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
      wide
      onClose={onClose}
      title="Quality check"
      description={garment.item.garmentCode}
      onSubmit={submit}
      footer={<Footer label={result === "PASS" ? "Pass and mark ready" : "Fail and send for alteration"} danger={result === "FAIL"} loading={isLoading} onClose={onClose} />}
    >
      <div className="space-y-4">
        {error && <Alert tone="danger">{error}</Alert>}
        <fieldset className="space-y-2">
          <legend className="mb-1 text-sm font-medium text-charcoal-700">Checklist</legend>
          {checklist.map((c, i) => (
            <CheckboxField
              key={c.label}
              label={c.label}
              checked={c.passed}
              onChange={(e) => setChecklist(checklist.map((x, j) => (j === i ? { ...x, passed: e.target.checked } : x)))}
            />
          ))}
        </fieldset>
        <TextAreaField id="qc-defects" label="Defects found" value={defects} onChange={(e) => setDefects(e.target.value)} maxLength={1000} rows={2} error={errors.defects} required={result === "FAIL"} hint="Leave empty when everything passed." />
        <TextAreaField id="qc-notes" label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} rows={2} />
        {result === "FAIL" && <AlterationPlanFields plan={plan} onChange={setPlan} errors={errors} />}
      </div>
    </Dialog>
  );
}
