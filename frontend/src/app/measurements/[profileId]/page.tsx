"use client";

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useProfileQuery, useTemplateQuery, useUpdateProfileMutation, useVersionQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { formatDate, formatDateTime } from "@/lib/format";
import type { LengthUnit, ProfileDetail, TemplateField } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SegmentedControl, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { FilesPanel } from "@/components/customers/FilesPanel";
import { CompareView } from "@/components/measurements/CompareView";
import { VersionForm } from "@/components/measurements/VersionForm";
import { displayValue } from "@/components/measurements/display";

function EditProfileDialog({ detail, open, onClose }: { detail: ProfileDetail; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const p = detail.profile;
  const [form, setForm] = useState({ label: p.label, fitContext: p.fitContext ?? "", active: p.active });
  // The version the draft was based on; a refetch after STALE_RECORD must not silently rebase the draft.
  const [baseVersion] = useState(p.rowVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [update, { isLoading }] = useUpdateProfileMutation();

  const submit = async () => {
    if (!form.label.trim()) {
      setErrors({ label: "This field is required." });
      return;
    }
    try {
      await update({
        id: p.id,
        customerId: p.customerId,
        body: { label: form.label.trim(), fitContext: form.fitContext.trim() || undefined, active: form.active, rowVersion: baseVersion },
      }).unwrap();
      toast.success("Profile updated.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit profile"
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={isLoading}>
            Save changes
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}
        <TextField label="Profile name" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} error={errors.label} maxLength={80} required />
        <TextField label="Fit notes" value={form.fitContext} onChange={(e) => setForm({ ...form, fitContext: e.target.value })} error={errors.fitContext} maxLength={200} />
        <CheckboxField
          label="Profile is active"
          description="Inactive profiles keep their history but can't receive new versions."
          checked={form.active}
          onChange={(e) => setForm({ ...form, active: e.target.checked })}
        />
      </div>
    </Dialog>
  );
}

function VersionPanel({ detail, versionNo, unit, fields }: { detail: ProfileDetail; versionNo: number; unit: LengthUnit; fields: TemplateField[] }) {
  const isLatest = detail.latest?.versionNo === versionNo;
  const { data: fetched, error, isLoading, refetch } = useVersionQuery({ profileId: detail.profile.id, versionNo }, { skip: isLatest });
  const version = isLatest ? detail.latest : fetched;

  if (!isLatest && isLoading) return <LoadingState />;
  if (!version) return <ErrorState error={error} onRetry={refetch} />;
  const choicesFor = (key: string) => fields.find((f) => f.fieldKey === key)?.choices;
  const values = [...version.values].sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {`Version ${version.versionNo}`}
          {isLatest && <Badge tone="wine">Latest</Badge>}
        </span>
      }
    >
      <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-champagne-100 px-5 py-3 text-xs text-charcoal-500">
        <span>{`Measured on ${formatDate(version.effectiveDate)}`}</span>
        <span>{`Captured by ${version.capturedByName} on ${formatDateTime(version.createdAt)}`}</span>
        <span>{`Entered in ${version.unit === "IN" ? "Inches" : "Centimetres"}`}</span>
        <span>{`Template revision ${version.templateRevision}`}</span>
      </div>
      <dl className="grid grid-cols-2 gap-px bg-champagne-100 sm:grid-cols-3 lg:grid-cols-4">
        {values.map((v) => (
          <div key={v.fieldKey} className="bg-white px-5 py-3">
            <dt className="text-xs text-charcoal-500">{v.label}</dt>
            <dd className="mt-0.5 text-lg font-medium tabular-nums text-charcoal-900">{displayValue(v, unit, choicesFor(v.fieldKey))}</dd>
          </div>
        ))}
      </dl>
      {version.notes && (
        <div className="border-t border-champagne-100 px-5 py-3 text-sm">
          <span className="text-xs font-medium uppercase tracking-wide text-charcoal-400">Notes</span>
          <p className="mt-0.5 whitespace-pre-line text-charcoal-700">{version.notes}</p>
        </div>
      )}
    </Card>
  );
}

function ProfileView() {
  const params = useParams<{ profileId: string }>();
  const profileId = Number(params.profileId);
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const canManage = useCan("MEASUREMENT_MANAGE");
  const canView = useCan("MEASUREMENT_VIEW");
  const canOrder = useCan("ORDER_MANAGE");
  const { data: detail, error, isLoading, refetch } = useProfileQuery(profileId, { skip: !canView || !Number.isFinite(profileId) });
  const garmentTypeId = detail?.profile.garmentTypeId;
  const { data: template } = useTemplateQuery({ garmentTypeId: garmentTypeId ?? 0 }, { skip: !garmentTypeId });
  const [displayUnit, setDisplayUnit] = useState<LengthUnit>();
  const [editOpen, setEditOpen] = useState(false);

  const setQuery = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(search.toString());
    for (const [k, v] of Object.entries(changes)) {
      if (v === undefined) next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  if (!canView) {
    return (
      <>
        <PageHeader title="Measurements" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !detail) {
    return (
      <>
        <PageHeader title="Measurements" />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const p = detail.profile;
  const unit = displayUnit ?? detail.latest?.unit ?? "IN";
  const fields = template?.fields ?? [];
  const writable = canManage && p.active && detail.customerActive;
  const versions = detail.versions;
  const latestNo = p.latestVersionNo;
  const recording = search.get("record") === "1" && writable;
  const comparing = search.get("compare") === "1" && versions.length > 1;
  const selected = Number(search.get("v")) || latestNo;
  const from = Number(search.get("from")) || (versions[1]?.versionNo ?? latestNo);
  const to = Number(search.get("to")) || latestNo;
  const garment = p.garmentTypeName;

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Customers", href: "/customers" },
          { label: detail.customerName, href: `/customers/${p.customerId}?tab=measurements` },
          { label: `${garment} · ${p.label}` },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {garment} — {p.label}
            {!p.active && <Badge>Inactive</Badge>}
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            <span>
              {detail.customerName} · <span className="font-mono">{detail.customerCode}</span>
            </span>
            {p.fitContext && <span>{p.fitContext}</span>}
          </span>
        }
        actions={
          !recording && (
            <>
              {canManage && detail.customerActive && (
                <Button variant="secondary" icon="edit" onClick={() => setEditOpen(true)}>
                  Edit
                </Button>
              )}
              {versions.length > 1 && !comparing && (
                <Button variant="secondary" icon="compare" onClick={() => setQuery({ compare: "1", v: undefined })}>
                  Compare versions
                </Button>
              )}
              {canOrder && p.active && detail.customerActive && latestNo > 0 && (
                <LinkButton variant="secondary" icon="orders" href={`/orders/new?profileId=${p.id}`}>
                  Use in order
                </LinkButton>
              )}
              {writable && (
                <Button icon="plus" onClick={() => setQuery({ record: "1", compare: undefined })}>
                  Record new version
                </Button>
              )}
            </>
          )
        }
      />

      {!detail.customerActive && (
        <div className="mb-5">
          <Alert tone="warning">This customer is inactive. Measurements are read-only until the customer is reactivated.</Alert>
        </div>
      )}
      {detail.customerActive && !p.active && (
        <div className="mb-5">
          <Alert tone="warning">This profile is inactive. Reactivate it to record new measurements.</Alert>
        </div>
      )}

      {recording ? (
        template ? (
          <VersionForm
            detail={detail}
            fields={fields}
            onDone={(no) => setQuery({ record: undefined, v: String(no) })}
            onCancel={() => {
              refetch();
              setQuery({ record: undefined });
            }}
          />
        ) : (
          <LoadingState />
        )
      ) : versions.length === 0 ? (
        <Card>
          <EmptyState
            icon="ruler"
            title="No measurements recorded yet"
            message="Record the first set of measurements for this profile."
            action={writable && <Button icon="plus" onClick={() => setQuery({ record: "1" })}>Record measurements</Button>}
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {comparing ? (
                <Button size="sm" variant="ghost" icon="chevronLeft" onClick={() => setQuery({ compare: undefined, from: undefined, to: undefined })}>
                  Back to version
                </Button>
              ) : (
                <span />
              )}
              <SegmentedControl
                label="Display unit"
                value={unit}
                onChange={setDisplayUnit}
                options={[
                  { value: "IN", label: "Inches" },
                  { value: "CM", label: "Centimetres" },
                ]}
              />
            </div>
            {comparing ? (
              <CompareView
                profileId={p.id}
                versions={versions}
                from={from}
                to={to}
                unit={unit}
                fields={fields}
                onChange={(f, tt) => setQuery({ from: String(f), to: String(tt) })}
              />
            ) : (
              <VersionPanel detail={detail} versionNo={versions.some((v) => v.versionNo === selected) ? selected : latestNo} unit={unit} fields={fields} />
            )}
          </div>
          <Card title="Version history" className="self-start">
            <ol className="divide-y divide-champagne-100">
              {versions.map((v) => {
                const current = !comparing && (selected === v.versionNo || (!versions.some((x) => x.versionNo === selected) && v.versionNo === latestNo));
                return (
                  <li key={v.versionNo}>
                    <button
                      type="button"
                      onClick={() => setQuery({ v: String(v.versionNo), compare: undefined })}
                      aria-current={current ? "true" : undefined}
                      className={`flex w-full items-start justify-between gap-2 px-5 py-3 text-left text-sm hover:bg-champagne-50 ${current ? "bg-wine-50/60" : ""}`}
                    >
                      <span>
                        <span className="block font-medium text-charcoal-800">{`V${v.versionNo}`}</span>
                        <span className="block text-xs text-charcoal-500">{formatDate(v.effectiveDate)} · {v.capturedByName}</span>
                      </span>
                      {v.versionNo === latestNo && <Badge tone="wine">Latest</Badge>}
                    </button>
                  </li>
                );
              })}
            </ol>
          </Card>
        </div>
      )}

      <div className="mt-6">
        <FilesPanel scope={{ customerId: p.customerId, profileId: p.id }} canManage={writable} title="Reference images" />
      </div>

      {editOpen && <EditProfileDialog detail={detail} open={editOpen} onClose={() => setEditOpen(false)} />}
    </>
  );
}

export default function MeasurementProfilePage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <ProfileView />
    </Suspense>
  );
}
