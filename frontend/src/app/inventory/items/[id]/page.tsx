"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useInventoryItemQuery, useStockMovementsQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { INVENTORY_CATEGORY_LABELS, MOVEMENT_LABELS, UNIT_LABELS } from "@/lib/labels";
import type { StockMovement } from "@/lib/types";
import { Alert, Badge, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { AdjustStockDialog, formatStock, ItemDialog, UseStockDialog } from "@/components/inventory/ItemDialogs";
import { ReceiptDialog } from "@/components/inventory/PurchaseDialogs";

type DialogKind = "edit" | "use" | "adjust" | "receive";

function MovementDetails({ m, canOpenOrders }: { m: StockMovement; canOpenOrders: boolean }) {
  return (
    <>
      {m.supplierName && <span className="block">{`${m.supplierName}${m.billNumber ? ` · Bill ${m.billNumber}` : ""}`}</span>}
      {m.garmentCode && (
        <span className="block">
          {"Garment "}
          {canOpenOrders ? (
            <Link href={`/orders/${m.orderId}/items/${m.orderItemId}`} className="text-wine-700 hover:underline">
              {m.garmentCode}
            </Link>
          ) : (
            m.garmentCode
          )}
        </span>
      )}
      {m.reason && <span className="block text-charcoal-500">{m.reason}</span>}
      {m.unitCost != null && <span className="block text-xs text-charcoal-400">{`${formatMoney(m.unitCost)} per unit`}</span>}
    </>
  );
}

export default function InventoryItemPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const canView = useCan("INVENTORY_VIEW");
  const canManage = useCan("INVENTORY_MANAGE");
  const canOpenOrders = useCan("ORDER_VIEW");
  const [page, setPage] = useState(0);
  const [dialog, setDialog] = useState<DialogKind>();
  const skip = !canView || !Number.isSafeInteger(id);
  const { currentData: item, error, isFetching, refetch } = useInventoryItemQuery(id, { skip });
  const movements = useStockMovementsQuery({ itemId: id, page }, { skip });

  const crumbs = [{ label: "Stock items", href: "/inventory" }, { label: item?.sku ?? "Item" }];
  if (!canView) {
    return (
      <>
        <PageHeader title="Stock item" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isFetching && !item) return <LoadingState />;
  if (error || !item) {
    return (
      <>
        <PageHeader title="Stock item" crumbs={crumbs} />
        <Card>
          <ErrorState error={error} onRetry={skip ? undefined : refetch} />
        </Card>
      </>
    );
  }
  const close = () => setDialog(undefined);
  const data = movements.data;

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {item.name}
            {item.lowStock && <Badge tone={item.stockQuantity === 0 ? "danger" : "warning"}>{item.stockQuantity === 0 ? "Out of stock" : "Low stock"}</Badge>}
            {!item.active && <Badge>Inactive</Badge>}
          </span>
        }
        description={<span className="font-mono">{item.sku}</span>}
        actions={
          canManage && (
            <>
              {item.active && (
                <Button icon="plus" onClick={() => setDialog("receive")}>
                  Record purchase
                </Button>
              )}
              {item.active && item.stockQuantity > 0 && (
                <Button variant="secondary" icon="scissors" onClick={() => setDialog("use")}>
                  Use stock
                </Button>
              )}
              <Button variant="secondary" onClick={() => setDialog("adjust")}>
                Adjust
              </Button>
              <Button variant="ghost" icon="edit" onClick={() => setDialog("edit")}>
                Edit
              </Button>
            </>
          )
        }
      />
      {item.lowStock && (
        <div className="mb-5">
          <Alert tone="warning">{`Stock is at or below the reorder level of ${formatStock(item.reorderLevel, item.unit)}.`}</Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card title="Movement history" className="min-w-0">
          {movements.isLoading ? (
            <LoadingState />
          ) : movements.error || !data ? (
            <ErrorState error={movements.error} onRetry={movements.refetch} />
          ) : data.items.length === 0 ? (
            <EmptyState icon="history" title="No stock movements yet" />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Movement history</caption>
                  <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                    <tr>
                      <th scope="col" className="px-5 py-3 font-medium">When</th>
                      <th scope="col" className="px-5 py-3 font-medium">Movement</th>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Change</th>
                      <th scope="col" className="px-5 py-3 text-right font-medium">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-champagne-100">
                    {data.items.map((m) => (
                      <tr key={m.id}>
                        <td className="px-5 py-3 align-top">
                          {formatDateTime(m.occurredAt)}
                          <span className="block text-xs text-charcoal-400">{m.actorName}</span>
                        </td>
                        <td className="px-5 py-3 align-top wrap-anywhere">
                          <span className="font-medium">{MOVEMENT_LABELS[m.type]}</span>
                          <MovementDetails m={m} canOpenOrders={canOpenOrders} />
                        </td>
                        <td className={`px-5 py-3 text-right align-top font-medium tabular-nums ${m.quantity < 0 ? "text-danger-700" : "text-success-700"}`}>
                          {`${m.quantity > 0 ? "+" : "−"}${formatNumber(Math.abs(m.quantity), 3)}`}
                        </td>
                        <td className="px-5 py-3 text-right align-top tabular-nums">{formatStock(m.balanceAfter, item.unit)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={setPage} />
            </>
          )}
        </Card>
        <Card title="Item details">
          <div className="p-5">
            <p className="mb-4 font-display text-3xl" data-testid="stock-quantity">
              {formatStock(item.stockQuantity, item.unit)}
            </p>
            <DescriptionList
              items={[
                { label: "Category", value: INVENTORY_CATEGORY_LABELS[item.category] },
                { label: "Unit", value: UNIT_LABELS[item.unit] },
                { label: "Reorder level", value: item.reorderLevel > 0 ? formatStock(item.reorderLevel, item.unit) : "No alert" },
                { label: "Preferred supplier", value: item.supplierName ?? "—" },
              ]}
            />
            {item.notes && <p className="mt-4 whitespace-pre-line rounded-lg bg-champagne-50 p-3 text-sm">{item.notes}</p>}
          </div>
        </Card>
      </div>
      {dialog === "edit" && <ItemDialog item={item} onClose={close} />}
      {dialog === "use" && <UseStockDialog item={item} onClose={close} />}
      {dialog === "adjust" && <AdjustStockDialog item={item} onClose={close} />}
      {dialog === "receive" && <ReceiptDialog initialItem={item} onClose={close} />}
    </>
  );
}
