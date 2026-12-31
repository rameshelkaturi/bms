"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useInventoryItemsQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import type { InventoryCategory, StatusFilter } from "@/lib/types";
import { INVENTORY_CATEGORY_LABELS } from "@/lib/labels";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/Field";
import { formatStock, ItemDialog } from "@/components/inventory/ItemDialogs";

function InventoryView() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const canView = useCan("INVENTORY_VIEW");
  const canManage = useCan("INVENTORY_MANAGE");
  const q = params.get("q") ?? "";
  const category = (params.get("category") as InventoryCategory | null) ?? "";
  const status = (params.get("status") as StatusFilter | null) ?? "ACTIVE";
  const lowStock = params.get("lowStock") === "true";
  const page = Math.max(0, Number(params.get("page")) || 0);
  const [creating, setCreating] = useState(false);

  const update = (changes: Record<string, string | number | undefined>) => {
    const next = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined || v === "" || (k === "page" && v === 0)) next.delete(k);
      else next.set(k, String(v));
    }
    if (!("page" in changes)) next.delete("page");
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { data, error, isLoading, isFetching, refetch } = useInventoryItemsQuery(
    { q, category, status, lowStock: lowStock || undefined, page, size: 25 },
    { skip: !canView },
  );

  if (!canView) {
    return (
      <>
        <PageHeader title="Stock items" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Stock items"
        description="Fabric and accessory stock levels, reorder alerts and movement history."
        actions={
          canManage && (
            <Button icon="plus" onClick={() => setCreating(true)}>
              New item
            </Button>
          )
        }
      />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 md:grid-cols-4 md:items-end">
          <TextField label="Search" type="search" value={q} onChange={(e) => update({ q: e.target.value })} placeholder="Name or SKU" />
          <SelectField label="Category" value={category} onChange={(e) => update({ category: e.target.value })}>
            <option value="">All categories</option>
            {(Object.keys(INVENTORY_CATEGORY_LABELS) as InventoryCategory[]).map((c) => (
              <option key={c} value={c}>
                {INVENTORY_CATEGORY_LABELS[c]}
              </option>
            ))}
          </SelectField>
          <SelectField label="Status" value={status} disabled={lowStock} onChange={(e) => update({ status: e.target.value === "ACTIVE" ? undefined : e.target.value })}>
            <option value="ACTIVE">Active</option>
            <option value="INACTIVE">Inactive</option>
            <option value="ALL">All</option>
          </SelectField>
          <CheckboxField label="Low stock only" checked={lowStock} onChange={(e) => update({ lowStock: e.target.checked ? "true" : undefined })} />
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState icon="box" title="No stock items match" message={canManage ? "Add fabrics and accessories to track their stock." : undefined} />
        ) : (
          <div className={isFetching ? "opacity-60 transition-opacity" : ""} aria-busy={isFetching}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Stock items</caption>
                <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                  <tr>
                    <th scope="col" className="px-5 py-3 font-medium">Item</th>
                    <th scope="col" className="px-5 py-3 font-medium">Category</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">In stock</th>
                    <th scope="col" className="px-5 py-3 text-right font-medium">Reorder level</th>
                    <th scope="col" className="px-5 py-3 font-medium">Supplier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-champagne-100">
                  {data.items.map((i) => (
                    <tr key={i.id}>
                      <td className="px-5 py-3">
                        <Link href={`/inventory/items/${i.id}`} className="font-medium text-wine-800 hover:underline">
                          {i.name}
                        </Link>
                        <span className="block font-mono text-xs text-charcoal-400">{i.sku}</span>
                        <span className="mt-1 flex gap-1">
                          {i.lowStock && <Badge tone={i.stockQuantity === 0 ? "danger" : "warning"}>{i.stockQuantity === 0 ? "Out of stock" : "Low stock"}</Badge>}
                          {!i.active && <Badge>Inactive</Badge>}
                        </span>
                      </td>
                      <td className="px-5 py-3">{INVENTORY_CATEGORY_LABELS[i.category]}</td>
                      <td className="px-5 py-3 text-right font-medium tabular-nums">{formatStock(i.stockQuantity, i.unit)}</td>
                      <td className="px-5 py-3 text-right tabular-nums text-charcoal-500">{i.reorderLevel > 0 ? formatStock(i.reorderLevel, i.unit) : "—"}</td>
                      <td className="px-5 py-3 text-charcoal-600">{i.supplierName ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(p) => update({ page: p })} />
          </div>
        )}
      </Card>
      {creating && <ItemDialog onClose={() => setCreating(false)} onSaved={(i) => router.push(`/inventory/items/${i.id}`)} />}
    </>
  );
}

export default function InventoryPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <InventoryView />
    </Suspense>
  );
}
