"use client";

import { useState } from "react";
import { useSuppliersQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatMobile } from "@/lib/format";
import type { Supplier } from "@/lib/types";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { CheckboxField } from "@/components/ui/Field";
import { SupplierDialog } from "@/components/inventory/PurchaseDialogs";

export default function SuppliersPage() {
  const canView = useCan("INVENTORY_VIEW");
  const canManage = useCan("INVENTORY_MANAGE");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [editing, setEditing] = useState<Supplier | "new">();
  const { data, error, isLoading, refetch } = useSuppliersQuery({ includeInactive: includeInactive || undefined }, { skip: !canView });

  if (!canView) {
    return (
      <>
        <PageHeader title="Suppliers" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Who the boutique buys fabric and accessories from."
        actions={
          canManage && (
            <Button icon="plus" onClick={() => setEditing("new")}>
              New supplier
            </Button>
          )
        }
      />
      <Card>
        <div className="border-b border-champagne-100 p-4">
          <CheckboxField label="Show inactive suppliers" checked={includeInactive} onChange={(e) => setIncludeInactive(e.target.checked)} />
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.length === 0 ? (
          <EmptyState icon="customers" title="No suppliers yet" />
        ) : (
          <ul className="divide-y divide-champagne-100">
            {data.map((s) => (
              <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm">
                <div className="min-w-0 wrap-anywhere">
                  <p className="flex items-center gap-2 font-medium text-charcoal-800">
                    {s.name}
                    {!s.active && <Badge>Inactive</Badge>}
                  </p>
                  <p className="text-charcoal-500">
                    {[s.contactName, s.mobile && formatMobile(s.mobile), s.email].filter(Boolean).join(" · ") || "No contact details"}
                  </p>
                  {s.address && <p className="text-xs text-charcoal-400">{s.address}</p>}
                </div>
                {canManage && (
                  <Button size="sm" variant="secondary" icon="edit" onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                    Edit
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
      {editing && <SupplierDialog supplier={editing === "new" ? undefined : editing} onClose={() => setEditing(undefined)} />}
    </>
  );
}
