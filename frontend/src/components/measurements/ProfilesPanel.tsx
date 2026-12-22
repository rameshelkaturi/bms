"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateProfileMutation, useCustomerProfilesQuery, useGarmentTypesQuery } from "@/lib/api";
import { errorMessage, fieldErrors, toProblem } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SelectField, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";

export function ProfilesPanel({ customer, canManage }: { customer: Customer; canManage: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const { data: profiles, error, isLoading, refetch } = useCustomerProfilesQuery(customer.id);
  const [open, setOpen] = useState(false);
  const { data: garmentTypes } = useGarmentTypesQuery(undefined, { skip: !open });
  const [form, setForm] = useState({ garmentTypeId: "", label: "", fitContext: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [create, { isLoading: creating }] = useCreateProfileMutation();
  const editable = canManage && customer.active;

  const start = () => {
    setForm({ garmentTypeId: "", label: "Regular fit", fitContext: "" });
    setErrors({});
    setFormError(undefined);
    setOpen(true);
  };

  const submit = async () => {
    const local: Record<string, string> = {};
    if (!form.garmentTypeId) local.garmentTypeId = "This field is required.";
    if (!form.label.trim()) local.label = "This field is required.";
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      const created = await create({
        customerId: customer.id,
        body: { garmentTypeId: Number(form.garmentTypeId), label: form.label.trim(), fitContext: form.fitContext.trim() || undefined },
      }).unwrap();
      toast.success("Measurement profile created.");
      router.push(`/measurements/${created.id}?record=1`);
    } catch (err) {
      const fe = fieldErrors(err);
      if (toProblem(err).code === "PROFILE_LABEL_EXISTS") fe.label = errorMessage(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  return (
    <Card
      title="Measurement profiles"
      actions={
        editable && (
          <Button size="sm" icon="plus" onClick={start}>
            New measurement profile
          </Button>
        )
      }
    >
      {isLoading ? (
        <LoadingState />
      ) : error || !profiles ? (
        <ErrorState error={error} onRetry={refetch} />
      ) : profiles.length === 0 ? (
        <EmptyState
          icon="ruler"
          title="No measurement profiles yet"
          message="Create a profile for a garment type to start recording measurements."
          action={editable && <Button icon="plus" onClick={start}>New measurement profile</Button>}
        />
      ) : (
        <ul className="grid gap-4 p-5 sm:grid-cols-2">
          {profiles.map((p) => (
            <li key={p.id}>
              <Link
                href={`/measurements/${p.id}`}
                className={`group block h-full rounded-xl border p-4 transition-colors hover:border-wine-300 hover:bg-wine-50/40 ${
                  p.active ? "border-champagne-200 bg-white" : "border-dashed border-charcoal-200 bg-charcoal-50/50"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wide text-rosegold">{p.garmentTypeName}</p>
                    <p className="mt-0.5 truncate font-display text-lg text-charcoal-900">{p.label}</p>
                    {p.fitContext && <p className="truncate text-sm text-charcoal-500">{p.fitContext}</p>}
                  </div>
                  {!p.active && <Badge>Inactive</Badge>}
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-charcoal-500">
                  <span>
                    {p.latestVersion
                      ? `Version ${p.latestVersion.versionNo} · ${formatDate(p.latestVersion.effectiveDate)}`
                      : "No measurements recorded yet"}
                  </span>
                  <Icon name="chevronRight" size={16} className="text-charcoal-300 group-hover:text-wine-600" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="New measurement profile"
        description="A profile holds the measurement history for one garment type."
        onSubmit={submit}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Create &amp; record measurements
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && <Alert tone="danger">{formError}</Alert>}
          <SelectField
            label="Garment type"
            value={form.garmentTypeId}
            onChange={(e) => setForm({ ...form, garmentTypeId: e.target.value })}
            error={errors.garmentTypeId}
            required
          >
            <option value="">Select…</option>
            {garmentTypes?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Profile name"
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            error={errors.label}
            hint="Distinguishes multiple profiles for the same garment."
            maxLength={80}
            required
          />
          <TextField
            label="Fit notes"
            value={form.fitContext}
            onChange={(e) => setForm({ ...form, fitContext: e.target.value })}
            error={errors.fitContext}
            hint="For example: wedding season, post-pregnancy, loose fit."
            maxLength={200}
          />
        </div>
      </Dialog>
    </Card>
  );
}
