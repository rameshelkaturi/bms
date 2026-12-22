"use client";

import { useOrderTimelineQuery } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { AUDIT_ACTION_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";

/** Order history: every recorded change to the order, its garments, measurements, payments and files. */
export function OrderTimeline({ orderId }: { orderId: number }) {
  const { data, error, isLoading, refetch } = useOrderTimelineQuery(orderId);
  return (
    <Card title="Order history">
      {isLoading ? (
        <LoadingState />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState icon="history" title="No history yet" />
      ) : (
        <ol className="space-y-5 px-5 py-5">
          {data.items.map((e) => (
            <li key={e.id} className="flex gap-4">
              <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-wine-500 ring-4 ring-wine-50" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-medium text-charcoal-800">{AUDIT_ACTION_LABELS[e.action] ?? e.action}</p>
                <p className="text-sm text-charcoal-500">{e.summary}</p>
                <p className="mt-0.5 text-xs text-charcoal-400">
                  {e.actorName} · <time dateTime={e.occurredAt}>{formatDateTime(e.occurredAt)}</time>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
