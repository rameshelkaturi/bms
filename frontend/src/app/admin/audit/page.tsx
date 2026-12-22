"use client";

import { Fragment, useState } from "react";
import { useAuditEventsQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { SelectField, TextField } from "@/components/ui/Field";
import { AUDIT_ACTION_LABELS, ENTITY_LABELS } from "@/lib/labels";

const ENTITY_TYPES = ["CUSTOMER", "CUSTOMER_ADDRESS", "MEASUREMENT_PROFILE", "GARMENT_TYPE", "MEASUREMENT_TEMPLATE", "STAFF", "ROLE"];

/** Converts a yyyy-mm-dd date in IST to the matching UTC instant (start of day, or start of next day for "to"). */
function istInstant(date: string, endOfDay: boolean): string | undefined {
  if (!date) return undefined;
  const base = new Date(`${date}T00:00:00+05:30`);
  if (endOfDay) base.setUTCDate(base.getUTCDate() + 1);
  return base.toISOString();
}

export default function AuditPage() {
  const allowed = useCan("AUDIT_VIEW");
  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(0);
  const [expanded, setExpanded] = useState<number>();
  const { data, error, isLoading, isFetching, refetch } = useAuditEventsQuery(
    { entityType: entityType || undefined, entityId: entityId.trim() || undefined, from: istInstant(from, false), to: istInstant(to, true), page },
    { skip: !allowed },
  );

  if (!allowed) {
    return (
      <>
        <PageHeader title="Audit log" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setPage(0);
  };

  return (
    <>
      <PageHeader title="Audit log" description="A tamper-proof history of important changes." />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField label="Record type" value={entityType} onChange={(e) => resetPage(setEntityType)(e.target.value)}>
            <option value="">All records</option>
            {ENTITY_TYPES.map((e) => (
              <option key={e} value={e}>
                {ENTITY_LABELS[e] ?? e}
              </option>
            ))}
          </SelectField>
          <TextField label="Record ID" value={entityId} onChange={(e) => resetPage(setEntityId)(e.target.value)} maxLength={64} />
          <TextField label="From date" type="date" value={from} onChange={(e) => resetPage(setFrom)(e.target.value)} />
          <TextField label="To date" type="date" value={to} onChange={(e) => resetPage(setTo)(e.target.value)} />
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState icon="history" title="No audit events match these filters" />
        ) : (
          <div className={`overflow-x-auto ${isFetching ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <caption className="sr-only">Audit log</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">When</th>
                  <th scope="col" className="px-5 py-3 font-medium">Who</th>
                  <th scope="col" className="px-5 py-3 font-medium">Action</th>
                  <th scope="col" className="px-5 py-3 font-medium">Record</th>
                  <th scope="col" className="px-5 py-3"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {data.items.map((e) => (
                  <Fragment key={e.id}>
                    <tr className="align-top hover:bg-champagne-50/60">
                      <td className="whitespace-nowrap px-5 py-3 text-charcoal-600">{formatDateTime(e.occurredAt)}</td>
                      <td className="px-5 py-3">{e.actorName}</td>
                      <td className="px-5 py-3">
                        <span className="block font-medium text-charcoal-800">{AUDIT_ACTION_LABELS[e.action] ?? e.action}</span>
                        <span className="block text-xs text-charcoal-500">{e.summary}</span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs text-charcoal-600">
                        {e.entityType} #{e.entityId}
                      </td>
                      <td className="px-5 py-3 text-right">
                        {(e.before || e.after) && (
                          <Button size="sm" variant="ghost" aria-expanded={expanded === e.id} onClick={() => setExpanded(expanded === e.id ? undefined : e.id)}>
                            {expanded === e.id ? "Hide" : "Details"}
                          </Button>
                        )}
                      </td>
                    </tr>
                    {expanded === e.id && (
                      <tr>
                        <td colSpan={5} className="bg-charcoal-50/60 px-5 py-3">
                          <div className="grid gap-3 md:grid-cols-2">
                            <div>
                              <p className="mb-1 text-xs font-medium uppercase text-charcoal-400">Before</p>
                              <pre className="overflow-x-auto rounded-md bg-white p-3 text-xs text-charcoal-700">{JSON.stringify(e.before ?? {}, null, 2)}</pre>
                            </div>
                            <div>
                              <p className="mb-1 text-xs font-medium uppercase text-charcoal-400">After</p>
                              <pre className="overflow-x-auto rounded-md bg-white p-3 text-xs text-charcoal-700">{JSON.stringify(e.after ?? {}, null, 2)}</pre>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={setPage} />
          </div>
        )}
      </Card>
    </>
  );
}
