"use client";

import Link from "next/link";
import { useDesignPreferencesQuery } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { DESIGN_FIELD_LABELS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { DesignSummary } from "@/components/orders/DesignFields";
import { ItemStatusBadge } from "@/components/orders/StatusBadges";

/** Customer 360 Design preferences tab (FR-002, UX-05), built from the customer's confirmed garments. */
export function DesignPreferencesPanel({ customerId }: { customerId: number }) {
  const { data, error, isLoading, refetch } = useDesignPreferencesQuery(customerId);

  if (isLoading) return <LoadingState />;
  if (error || !data) {
    return (
      <Card>
        <ErrorState error={error} onRetry={refetch} />
      </Card>
    );
  }
  if (data.designs.length === 0) {
    return (
      <Card>
        <EmptyState icon="scissors" title="No design history yet" message="Design details of confirmed orders appear here." />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {data.preferences.length > 0 && (
        <Card title="Usual choices">
          <dl className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.preferences.map((p) => (
              <div key={p.attribute}>
                <dt className="text-xs font-medium uppercase tracking-wide text-charcoal-400">{DESIGN_FIELD_LABELS[p.attribute]}</dt>
                {p.values.map((v) => (
                  <dd key={v.value} className="mt-1 text-sm text-charcoal-800">
                    {v.value} <span className="text-xs text-charcoal-400">{`×${v.count}`}</span>
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </Card>
      )}
      <Card title="Past designs">
        <ul className="divide-y divide-champagne-100">
          {data.designs.map((d) => (
            <li key={d.itemId} className="space-y-3 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Link href={`/orders/${d.orderId}/items/${d.itemId}`} className="font-medium text-wine-800 hover:underline">
                  {`${d.garmentCode} · ${d.garmentTypeName}`}
                </Link>
                <ItemStatusBadge status={d.status} />
                <span className="text-xs text-charcoal-500">
                  {`Booked ${formatDate(d.orderDate)}${d.fileCount ? ` · ${d.fileCount} reference file(s)` : ""}`}
                </span>
              </div>
              <DesignSummary design={d.design} />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
