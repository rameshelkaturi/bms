"use client";

import Link from "next/link";
import { useState } from "react";
import { useCreateGarmentTypeMutation, useGarmentTypesQuery, useUpdateGarmentTypeMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, fieldErrors } from "@/lib/errors";
import type { GarmentType } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CheckboxField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";

interface FormState {
  code: string;
  name: string;
  displayOrder: string;
  active: boolean;
}

export default function GarmentTypesPage() {
  const toast = useToast();
  const allowed = useCan("CATALOGUE_MANAGE");
  const { data, error, isLoading, refetch } = useGarmentTypesQuery({ includeInactive: true }, { skip: !allowed });
  const [editing, setEditing] = useState<{ type?: GarmentType; form: FormState }>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [create, { isLoading: creating }] = useCreateGarmentTypeMutation();
  const [update, { isLoading: updating }] = useUpdateGarmentTypeMutation();

  if (!allowed) {
    return (
      <>
        <PageHeader title="Garment templates" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const open = (type?: GarmentType) => {
    setErrors({});
    setFormError(undefined);
    const nextOrder = (data?.reduce((m, g) => Math.max(m, g.displayOrder), 0) ?? 0) + 10;
    setEditing({
      type,
      form: type
        ? { code: type.code, name: type.name, displayOrder: String(type.displayOrder), active: type.active }
        : { code: "", name: "", displayOrder: String(nextOrder), active: true },
    });
  };

  const submit = async () => {
    if (!editing) return;
    const f = editing.form;
    const local: Record<string, string> = {};
    if (!editing.type && !/^[A-Z][A-Z0-9_]{1,31}$/.test(f.code)) local.code = "2–32 capital letters, digits or underscores, starting with a letter.";
    if (!f.name.trim()) local.name = "This field is required.";
    if (!/^\d{1,4}$/.test(f.displayOrder)) local.displayOrder = "Enter a number.";
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      if (editing.type) {
        await update({
          id: editing.type.id,
          body: { name: f.name.trim(), displayOrder: Number(f.displayOrder), active: f.active, rowVersion: editing.type.rowVersion },
        }).unwrap();
      } else {
        await create({ code: f.code, name: f.name.trim(), displayOrder: Number(f.displayOrder) }).unwrap();
      }
      toast.success("Garment type saved.");
      setEditing(undefined);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  const setForm = (patch: Partial<FormState>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });

  return (
    <>
      <PageHeader
        title="Garment templates"
        description="Configure garment types and the measurements captured for each."
        actions={
          <Button icon="plus" onClick={() => open()}>
            New garment type
          </Button>
        }
      />
      <Card>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.length === 0 ? (
          <EmptyState icon="template" title="No garment types yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Garment templates</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Name</th>
                  <th scope="col" className="px-5 py-3 font-medium">Code</th>
                  <th scope="col" className="px-5 py-3 font-medium">Display order</th>
                  <th scope="col" className="px-5 py-3 font-medium">Status</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {data.map((g) => (
                  <tr key={g.id} className="hover:bg-champagne-50/60">
                    <td className="px-5 py-3">
                      <span className="block font-medium text-charcoal-800">{g.name}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs">{g.code}</td>
                    <td className="px-5 py-3 tabular-nums">{g.displayOrder}</td>
                    <td className="px-5 py-3">
                      <Badge tone={g.active ? "success" : "neutral"}>{g.active ? "Active" : "Inactive"}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Link href={`/settings/garments/${g.id}`} className="inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium text-wine-700 hover:bg-wine-50">
                          Edit template
                        </Link>
                        <Button size="sm" variant="ghost" icon="edit" onClick={() => open(g)} aria-label={`Edit ${g.name}`}>
                          Edit
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(undefined)}
        title={editing?.type ? "Edit garment type" : "New garment type"}
        onSubmit={submit}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(undefined)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating || updating}>
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-4">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <TextField
              label="Code"
              value={editing.form.code}
              onChange={(e) => setForm({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "") })}
              error={errors.code}
              hint={editing.type ? "The code can't be changed after creation." : "2–32 capital letters, digits or underscores, starting with a letter."}
              disabled={!!editing.type}
              maxLength={32}
              required
            />
            <TextField label="Name" value={editing.form.name} onChange={(e) => setForm({ name: e.target.value })} error={errors.name} maxLength={80} required />
            <TextField
              label="Display order"
              inputMode="numeric"
              value={editing.form.displayOrder}
              onChange={(e) => setForm({ displayOrder: e.target.value.replace(/\D/g, "") })}
              error={errors.displayOrder}
              required
            />
            {editing.type && (
              <CheckboxField
                label="Garment type is active"
                description="Inactive types can't be used for new measurement profiles."
                checked={editing.form.active}
                onChange={(e) => setForm({ active: e.target.checked })}
              />
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
