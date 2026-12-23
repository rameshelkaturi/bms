import type { AlterationStatus, QcResult, TaskStatus, TrialStatus } from "@/lib/types";
import { ALTERATION_STATUS_LABELS, QC_RESULT_LABELS, TASK_STATUS_LABELS, TRIAL_STATUS_LABELS } from "@/lib/labels";
import { Badge } from "@/components/ui/Feedback";

type Tone = "neutral" | "success" | "warning" | "danger" | "wine";

const TASK_TONES: Record<TaskStatus, Tone> = {
  PENDING: "neutral",
  IN_PROGRESS: "warning",
  ON_HOLD: "danger",
  DONE: "success",
  CANCELLED: "neutral",
};

const TRIAL_TONES: Record<TrialStatus, Tone> = { SCHEDULED: "wine", COMPLETED: "success", CANCELLED: "neutral" };
const ALTERATION_TONES: Record<AlterationStatus, Tone> = { OPEN: "danger", DONE: "success", CANCELLED: "neutral" };

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={TASK_TONES[status]}>{TASK_STATUS_LABELS[status]}</Badge>;
}

export function TrialStatusBadge({ status }: { status: TrialStatus }) {
  return <Badge tone={TRIAL_TONES[status]}>{TRIAL_STATUS_LABELS[status]}</Badge>;
}

export function AlterationStatusBadge({ status }: { status: AlterationStatus }) {
  return <Badge tone={ALTERATION_TONES[status]}>{ALTERATION_STATUS_LABELS[status]}</Badge>;
}

export function QcResultBadge({ result }: { result: QcResult }) {
  return <Badge tone={result === "PASS" ? "success" : "danger"}>{QC_RESULT_LABELS[result]}</Badge>;
}
