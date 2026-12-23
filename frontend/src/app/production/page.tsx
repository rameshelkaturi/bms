"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useChangeItemStatusMutation, useGarmentTypesQuery, useProductionBoardQuery, useWorkloadQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import type { BoardCard, ItemStatus, OrderPriority } from "@/lib/types";
import { ITEM_ACTION_LABELS, ITEM_STATUS_LABELS, PRIORITY_LABELS, TASK_TYPE_LABELS } from "@/lib/labels";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { CheckboxField, SelectField, TextAreaField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { PriorityBadge } from "@/components/orders/StatusBadges";

function MoveDialog({ card, target, onClose }: { card: BoardCard; target: ItemStatus; onClose: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string>();
  const [error, setError] = useState<string>();
  const [change, { isLoading }] = useChangeItemStatusMutation();
  const g = card.garment;

  const submit = async () => {
    if (target === "ALTERATION" && !note.trim()) {
      setNoteError("Describe the alteration needed.");
      return;
    }
    try {
      await change({ id: g.orderId, customerId: g.customerId, itemId: g.itemId, body: { status: target, note: note.trim() || undefined, rowVersion: card.itemRowVersion } }).unwrap();
      toast.success(`${g.garmentCode} is now ${ITEM_STATUS_LABELS[target].toLowerCase()}.`);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <ConfirmDialog
      open
      title={`${ITEM_STATUS_LABELS[g.status]} → ${ITEM_STATUS_LABELS[target]}`}
      message={`${g.garmentCode} · ${g.garmentTypeName}`}
      confirmLabel="Update status"
      loading={isLoading}
      onConfirm={submit}
      onClose={onClose}
    >
      <div className="space-y-3">
        {error && <Alert tone="danger">{error}</Alert>}
        <TextAreaField id="board-note" label={target === "ALTERATION" ? "Alteration needed" : "Note"} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} error={noteError} required={target === "ALTERATION"} />
      </div>
    </ConfirmDialog>
  );
}

function GarmentCard({ card, canMove, onMove }: { card: BoardCard; canMove: boolean; onMove: (target: ItemStatus) => void }) {
  const g = card.garment;
  return (
    <li className={`rounded-lg border bg-white p-3 text-sm shadow-xs ${g.overdue ? "border-danger-600/40" : "border-champagne-200"}`} data-testid={`card-${g.garmentCode}`}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/orders/${g.orderId}/items/${g.itemId}`} className="font-mono text-xs font-medium text-wine-800 hover:underline">
          {g.garmentCode}
        </Link>
        <span className="flex flex-wrap justify-end gap-1">
          <PriorityBadge priority={g.priority} />
          {g.overdue && <Badge tone="danger">Overdue</Badge>}
        </span>
      </div>
      <p className="mt-1 font-medium text-charcoal-900">{`${g.garmentTypeName} × ${g.quantity}`}</p>
      <p className="text-xs text-charcoal-500">{g.customerName ? `${g.customerName} · ${g.customerCode}` : g.customerCode}</p>
      <p className="mt-1 text-xs text-charcoal-600">{`Due ${formatDate(g.dueDate)}`}</p>
      {card.nextTrialAt && <p className="text-xs text-wine-700">{`Trial ${formatDateTime(card.nextTrialAt)}`}</p>}
      {card.openTasks.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-charcoal-600">
          {card.openTasks.map((t) => (
            <li key={t.id}>{`${TASK_TYPE_LABELS[t.type]}: ${t.assigneeName ?? "not assigned"}${t.status === "ON_HOLD" ? " (on hold)" : ""}`}</li>
          ))}
        </ul>
      )}
      {canMove && card.nextStatuses.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {card.nextStatuses.map((s) => (
            <Button key={s} size="sm" variant={s === "ALTERATION" ? "ghost" : "secondary"} onClick={() => onMove(s)}>
              {ITEM_ACTION_LABELS[s] ?? ITEM_STATUS_LABELS[s]}
            </Button>
          ))}
        </div>
      )}
    </li>
  );
}

function BoardView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canView = useCan("PRODUCTION_VIEW");
  const canMove = useCan("PRODUCTION_UPDATE");
  const q = params.get("q") ?? "";
  const type = params.get("type") ?? "";
  const priority = (params.get("priority") as OrderPriority | null) ?? "";
  const tailor = params.get("tailor") ?? "";
  const overdue = params.get("overdue") === "true";
  const [term, setTerm] = useState(q);
  const [moving, setMoving] = useState<{ card: BoardCard; target: ItemStatus }>();

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (!v) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  useEffect(() => {
    const trimmed = term.trim();
    if (trimmed === q) return;
    const timer = setTimeout(() => update({ q: trimmed }), 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  const { data: types } = useGarmentTypesQuery(undefined, { skip: !canView });
  const { data: tailors } = useWorkloadQuery(undefined, { skip: !canView });
  const { data, error, isLoading, isFetching, refetch } = useProductionBoardQuery(
    { q: q || undefined, garmentTypeId: type ? Number(type) : undefined, priority: priority || undefined, assigneeId: tailor ? Number(tailor) : undefined, overdue: overdue || undefined },
    { skip: !canView },
  );

  if (!canView) {
    return (
      <>
        <PageHeader title="Production board" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Production board" description="Every garment in production, by stage." />
      <Card className="mb-5">
        <div className="grid gap-3 p-4 md:grid-cols-[1fr_auto_auto_auto] md:items-end">
          <div className="relative">
            <label htmlFor="board-search" className="sr-only">
              Search garments
            </label>
            <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
            <input
              id="board-search"
              type="search"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Garment code, order number or customer"
              className="h-10 w-full rounded-lg border border-charcoal-200 bg-white pl-10 pr-3 text-sm placeholder:text-charcoal-300 focus:border-wine-400 focus:outline-none focus:ring-2 focus:ring-wine-200"
            />
          </div>
          <SelectField label={<span className="sr-only">Garment</span>} value={type} onChange={(e) => update({ type: e.target.value })}>
            <option value="">All garments</option>
            {types?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Priority</span>} value={priority} onChange={(e) => update({ priority: e.target.value })}>
            <option value="">Any priority</option>
            {(Object.keys(PRIORITY_LABELS) as OrderPriority[]).map((p) => (
              <option key={p} value={p}>
                {PRIORITY_LABELS[p]}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Tailor</span>} value={tailor} onChange={(e) => update({ tailor: e.target.value })}>
            <option value="">All tailors</option>
            {tailors?.map((t) => (
              <option key={t.staffId} value={t.staffId}>
                {t.fullName}
              </option>
            ))}
          </SelectField>
          <CheckboxField label="Overdue only" checked={overdue} onChange={(e) => update({ overdue: e.target.checked ? "true" : undefined })} className="md:col-span-4" />
        </div>
      </Card>

      {isLoading ? (
        <LoadingState />
      ) : error || !data ? (
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      ) : data.total === 0 ? (
        <Card>
          <EmptyState icon="board" title="No garments in production" message="Garments appear here once their order is confirmed." />
        </Card>
      ) : (
        <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
          {data.truncated && (
            <div className="mb-3">
              <Alert tone="warning">{`Showing the first ${data.total} garments. Use the filters to narrow the board.`}</Alert>
            </div>
          )}
          <div className="flex gap-4 overflow-x-auto pb-4">
            {data.columns.map((col) => (
              <section key={col.stage} aria-label={ITEM_STATUS_LABELS[col.stage]} className="flex w-72 shrink-0 flex-col rounded-xl border border-champagne-200 bg-champagne-50/60">
                <header className="flex items-center justify-between border-b border-champagne-200 px-3 py-2.5">
                  <h2 className="text-sm font-semibold">{ITEM_STATUS_LABELS[col.stage]}</h2>
                  <span className="rounded-full bg-white px-2 text-xs text-charcoal-600 ring-1 ring-champagne-200">{col.count}</span>
                </header>
                {col.cards.length === 0 ? (
                  <p className="px-3 py-6 text-center text-xs text-charcoal-400">Nothing here</p>
                ) : (
                  <ul className="space-y-2 p-2">
                    {col.cards.map((c) => (
                      <GarmentCard key={c.garment.itemId} card={c} canMove={canMove} onMove={(target) => setMoving({ card: c, target })} />
                    ))}
                  </ul>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
      {moving && <MoveDialog card={moving.card} target={moving.target} onClose={() => setMoving(undefined)} />}
    </>
  );
}

export default function ProductionBoardPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <BoardView />
    </Suspense>
  );
}
