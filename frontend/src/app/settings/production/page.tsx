"use client";

import { useProductionStagesQuery, useUpdateProductionStageMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import type { ProductionStage } from "@/lib/types";
import { ITEM_STATUS_LABELS } from "@/lib/labels";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { CheckboxField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";

const DESCRIPTIONS: Partial<Record<ProductionStage["code"], string>> = {
  EMBROIDERY: "Embroidery, aari/maggam or other work done in-house or by an outside vendor, before or after stitching.",
  TRIAL: "Customer fittings. When switched off, stitched garments go straight to quality check.",
};

/** Production stage settings (FR-013, FR-030, UX-17). */
export default function ProductionStagesPage() {
  const canManage = useCan("CATALOGUE_MANAGE");
  const toast = useToast();
  const { data, error, isLoading, refetch } = useProductionStagesQuery(undefined, { skip: !canManage });
  const [update, { isLoading: saving }] = useUpdateProductionStageMutation();

  if (!canManage) {
    return (
      <>
        <PageHeader title="Production stages" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const toggle = async (stage: ProductionStage, enabled: boolean) => {
    try {
      await update({ code: stage.code, enabled, rowVersion: stage.rowVersion }).unwrap();
      toast.success(`${ITEM_STATUS_LABELS[stage.code]} ${enabled ? "switched on" : "switched off"}.`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader title="Production stages" description="Every garment moves through these stages in order. Optional stages can be switched on or off." />
      <Card>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : (
          <ol className="divide-y divide-champagne-100">
            {data.map((s, i) => (
              <li key={s.code} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 font-medium text-charcoal-900">
                    <span className="text-xs tabular-nums text-charcoal-400">{i + 1}</span>
                    {ITEM_STATUS_LABELS[s.code]}
                    {s.optional ? <Badge tone="wine">Optional</Badge> : <Badge>Always on</Badge>}
                  </p>
                  {DESCRIPTIONS[s.code] && <p className="mt-0.5 text-sm text-charcoal-500">{DESCRIPTIONS[s.code]}</p>}
                </div>
                {s.optional && (
                  <CheckboxField label="In use" checked={s.enabled} disabled={saving} onChange={(e) => toggle(s, e.target.checked)} aria-label={`${ITEM_STATUS_LABELS[s.code]} in use`} />
                )}
              </li>
            ))}
          </ol>
        )}
      </Card>
    </>
  );
}
