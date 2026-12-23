import type { ItemStatus, OrderPriority, OrderStatus, PaymentStatus } from "@/lib/types";
import { ITEM_STATUS_LABELS, ORDER_STATUS_LABELS, PAYMENT_STATUS_LABELS, PRIORITY_LABELS } from "@/lib/labels";
import { Badge } from "@/components/ui/Feedback";

type Tone = "neutral" | "success" | "warning" | "danger" | "wine";

const ORDER_TONES: Record<OrderStatus, Tone> = {
  DRAFT: "neutral",
  CONFIRMED: "wine",
  IN_PROGRESS: "warning",
  READY: "success",
  DELIVERED: "neutral",
  CANCELLED: "danger",
};

const ITEM_TONES: Record<ItemStatus, Tone> = {
  DRAFT: "neutral",
  RECEIVED: "wine",
  CUTTING: "warning",
  STITCHING: "warning",
  EMBROIDERY: "warning",
  TRIAL: "warning",
  ALTERATION: "danger",
  QUALITY_CHECK: "warning",
  READY: "success",
  DELIVERED: "neutral",
  CANCELLED: "danger",
};

const PAYMENT_TONES: Record<PaymentStatus, Tone> = { UNPAID: "danger", PARTIALLY_PAID: "warning", PAID: "success" };

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return <Badge tone={ORDER_TONES[status]}>{ORDER_STATUS_LABELS[status]}</Badge>;
}

export function ItemStatusBadge({ status }: { status: ItemStatus }) {
  return <Badge tone={ITEM_TONES[status]}>{ITEM_STATUS_LABELS[status]}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONES[status]}>{PAYMENT_STATUS_LABELS[status]}</Badge>;
}

export function PriorityBadge({ priority }: { priority: OrderPriority }) {
  if (priority === "NORMAL") return null;
  return <Badge tone={priority === "URGENT" ? "danger" : "warning"}>{PRIORITY_LABELS[priority]}</Badge>;
}

export function OverdueBadge({ overdue }: { overdue: boolean }) {
  return overdue ? <Badge tone="danger">Overdue</Badge> : null;
}
