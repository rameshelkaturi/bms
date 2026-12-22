"use client";

import { useState } from "react";
import { useCustomerActivityQuery } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { Card, EmptyState, ErrorState, LoadingState, Pagination } from "@/components/ui/Feedback";
import { AUDIT_ACTION_LABELS } from "@/lib/labels";

export function ActivityTimeline({ customerId }: { customerId: number }) {
  const [page, setPage] = useState(0);
  const { data, error, isLoading, refetch } = useCustomerActivityQuery({ id: customerId, page });

  return (
    <Card title="Activity history">
      {isLoading ? (
        <LoadingState />
      ) : error || !data ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : data.items.length === 0 ? (
        <EmptyState icon="history" title="No activity recorded yet" />
      ) : (
        <>
          <ol className="relative space-y-5 px-5 py-5">
            {data.items.map((e) => (
              <li key={e.id} className="relative flex gap-4">
                <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full bg-wine-500 ring-4 ring-wine-50" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-charcoal-800">{AUDIT_ACTION_LABELS[e.action] ?? e.summary}</p>
                  {e.summary && <p className="text-sm text-charcoal-500">{e.summary}</p>}
                  <p className="mt-0.5 text-xs text-charcoal-400">
                    {e.actorName} · <time dateTime={e.occurredAt}>{formatDateTime(e.occurredAt)}</time>
                  </p>
                </div>
              </li>
            ))}
          </ol>
          <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={setPage} />
        </>
      )}
    </Card>
  );
}
