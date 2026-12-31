"use client";

import Link from "next/link";
import { useState } from "react";
import { usePurchaseReceiptsQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDate, formatMoney, formatNumber } from "@/lib/format";
import { UNIT_SYMBOLS } from "@/lib/labels";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ReceiptDialog } from "@/components/inventory/PurchaseDialogs";

export default function PurchasesPage() {
  const canManage = useCan("INVENTORY_MANAGE");
  const [page, setPage] = useState(0);
  const [creating, setCreating] = useState(false);
  const { data, error, isLoading, refetch } = usePurchaseReceiptsQuery({ page }, { skip: !canManage });

  if (!canManage) {
    return (
      <>
        <PageHeader title="Purchases" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Purchases"
        description="Supplier bills and the stock they added."
        actions={
          <Button icon="plus" onClick={() => setCreating(true)}>
            Record purchase
          </Button>
        }
      />
      <Card>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState icon="clipboard" title="No purchases recorded yet" />
        ) : (
          <>
            <ul className="divide-y divide-champagne-100">
              {data.items.map((r) => (
                <li key={r.id} className="px-5 py-4 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-3">
                    <p className="font-medium text-charcoal-800">{`${r.supplierName}${r.billNumber ? ` · Bill ${r.billNumber}` : ""}`}</p>
                    <p className="font-medium tabular-nums">{formatMoney(r.totalCost)}</p>
                  </div>
                  <p className="text-xs text-charcoal-400">{`Received ${formatDate(r.receivedDate)} · entered by ${r.createdByName}`}</p>
                  <ul className="mt-2 space-y-0.5">
                    {r.lines.map((l, i) => (
                      <li key={`${l.itemId}-${i}`} className="flex flex-wrap justify-between gap-3">
                        <Link href={`/inventory/items/${l.itemId}`} className="text-wine-800 hover:underline">
                          {`${l.itemName} (${l.sku})`}
                        </Link>
                        <span className="tabular-nums text-charcoal-600">
                          {`${formatNumber(l.quantity, 3)} ${UNIT_SYMBOLS[l.unit]}${l.unitCost != null ? ` × ${formatMoney(l.unitCost)}` : ""}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                  {r.notes && <p className="mt-1 text-xs text-charcoal-500">{r.notes}</p>}
                </li>
              ))}
            </ul>
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={setPage} />
          </>
        )}
      </Card>
      {creating && <ReceiptDialog onClose={() => setCreating(false)} />}
    </>
  );
}
