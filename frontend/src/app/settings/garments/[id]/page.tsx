"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSaveTemplateMutation, useTemplateQuery } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, fieldErrors, isConflict } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { Choice, DataType, Template, TemplateField } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { CheckboxField, SelectField, TextField } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toaster";
import { DATA_TYPE_LABELS } from "@/lib/labels";

const DATA_TYPES: DataType[] = ["LENGTH", "NUMBER", "CHOICE", "BOOLEAN", "TEXT"];

interface Row {
  uid: string;
  persisted: boolean;
  fieldKey: string;
  label: string;
  dataType: DataType;
  required: boolean;
  minValue: string;
  maxValue: string;
  choices: Choice[];
  active: boolean;
}

let uidCounter = 0;
const uid = () => `row-${++uidCounter}`;

function toRows(template: Template): Row[] {
  return [...template.fields]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((f) => ({
      uid: uid(),
      persisted: true,
      fieldKey: f.fieldKey,
      label: f.label,
      dataType: f.dataType,
      required: f.required,
      minValue: f.minValue == null ? "" : String(f.minValue),
      maxValue: f.maxValue == null ? "" : String(f.maxValue),
      choices: f.choices ?? [],
      active: f.active,
    }));
}

function slug(label: string) {
  const s = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return /^[a-z]/.test(s) ? s : s ? `f_${s}`.slice(0, 40) : "";
}

const DECIMAL = /^\d{1,8}(\.\d{1,2})?$/;

export default function TemplateEditorPage() {
  const toast = useToast();
  const params = useParams<{ id: string }>();
  const garmentTypeId = Number(params.id);
  const allowed = useCan("CATALOGUE_MANAGE");
  const { data: template, error, isLoading, refetch } = useTemplateQuery({ garmentTypeId, includeInactive: true }, { skip: !allowed || !Number.isFinite(garmentTypeId) });
  const [rows, setRows] = useState<Row[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const [save, { isLoading: saving }] = useSaveTemplateMutation();

  const [loaded, setLoaded] = useState<typeof template>();
  if (template !== loaded) {
    setLoaded(template);
    if (template) {
      setRows(toRows(template));
      setDirty(false);
    }
  }

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const crumbs = [{ label: "Garment templates", href: "/settings/garments" }, { label: template?.garmentType.name ?? "…" }];

  if (!allowed) {
    return (
      <>
        <PageHeader title="Measurement template" crumbs={crumbs} />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !template) {
    return (
      <>
        <PageHeader title="Measurement template" crumbs={crumbs} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const update = (index: number, patch: Partial<Row>) => {
    setRows(rows.map((r, i) => (i === index ? { ...r, ...patch } : r)));
    setDirty(true);
  };
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    setRows(next);
    setDirty(true);
  };
  const addRow = () => {
    setRows([
      ...rows,
      { uid: uid(), persisted: false, fieldKey: "", label: "", dataType: "LENGTH", required: false, minValue: "0", maxValue: "200", choices: [], active: true },
    ]);
    setDirty(true);
  };
  const removeRow = (index: number) => {
    setRows(rows.filter((_, i) => i !== index));
    setDirty(true);
  };

  const validate = () => {
    const e: Record<string, string> = {};
    const keys = new Set<string>();
    rows.forEach((r, i) => {
      const p = `fields[${i}]`;
      if (!/^[a-z][a-z0-9_]{1,39}$/.test(r.fieldKey)) e[`${p}.fieldKey`] = "2–40 lowercase letters, digits or underscores, starting with a letter.";
      else if (keys.has(r.fieldKey)) e[`${p}.fieldKey`] = "This value is used more than once.";
      keys.add(r.fieldKey);
      if (!r.label.trim()) e[`${p}.label`] = "This field is required.";
      if (r.dataType === "LENGTH" || r.dataType === "NUMBER") {
        if (r.minValue && !DECIMAL.test(r.minValue)) e[`${p}.minValue`] = "Enter a number.";
        if (r.maxValue && !DECIMAL.test(r.maxValue)) e[`${p}.maxValue`] = "Enter a number.";
        if (!e[`${p}.minValue`] && !e[`${p}.maxValue`] && r.minValue && r.maxValue && Number(r.minValue) > Number(r.maxValue)) {
          e[`${p}.minValue`] = "Minimum must not exceed maximum.";
        }
      }
      if (r.dataType === "CHOICE") {
        if (r.choices.length === 0) e[`${p}.choices`] = "Add at least one option.";
        const values = new Set<string>();
        r.choices.forEach((c, j) => {
          if (!/^[A-Z0-9_]{1,40}$/.test(c.value) || values.has(c.value)) e[`${p}.choices[${j}].value`] = "Use unique capital letters, digits or underscores.";
          values.add(c.value);
          if (!c.label.trim()) e[`${p}.choices[${j}].label`] = "This field is required.";
        });
      }
    });
    if (!rows.some((r) => r.active)) e.form = "A template needs at least one active field.";
    return e;
  };

  const submit = async () => {
    const local = validate();
    setErrors(local);
    setFormError(local.form ?? (Object.keys(local).length ? "Please correct the highlighted fields." : undefined));
    if (Object.keys(local).length) return;
    const fields: TemplateField[] = rows.map((r, i) => {
      const numeric = r.dataType === "LENGTH" || r.dataType === "NUMBER";
      return {
        fieldKey: r.fieldKey,
        label: r.label.trim(),
        dataType: r.dataType,
        required: r.required,
        displayOrder: (i + 1) * 10,
        minValue: numeric && r.minValue ? Number(r.minValue) : undefined,
        maxValue: numeric && r.maxValue ? Number(r.maxValue) : undefined,
        choices: r.dataType === "CHOICE" ? r.choices.map((c) => ({ value: c.value, label: c.label.trim() })) : undefined,
        active: r.active,
      };
    });
    try {
      await save({ garmentTypeId, rowVersion: template.rowVersion, fields }).unwrap();
      toast.success("Template saved.");
      setDirty(false);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? "Please correct the highlighted fields." : errorMessage(err));
      if (isConflict(err)) refetch();
    }
  };

  const err = (i: number, key: string) => errors[`fields[${i}].${key}`];

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={`${template.garmentType.name} measurement template`}
        description={`Revision ${template.revision} · last updated ${formatDateTime(template.updatedAt)}`}
        actions={
          <>
            <Link href="/settings/garments" className="inline-flex h-10 items-center rounded-full border border-charcoal-200 bg-white px-4 text-sm font-medium hover:bg-champagne-50">
              Back
            </Link>
            <Button onClick={submit} loading={saving} disabled={!dirty}>
              Save template
            </Button>
          </>
        }
      />
      <div className="mb-5 space-y-3">
        <Alert tone="info">Changes apply to new measurement versions only. Existing versions keep the template revision they were recorded with.</Alert>
        {formError && <Alert tone="danger">{formError}</Alert>}
      </div>
      <ol className="space-y-4">
        {rows.map((r, i) => {
          const numeric = r.dataType === "LENGTH" || r.dataType === "NUMBER";
          return (
            <li key={r.uid}>
              <Card className={r.active ? "" : "opacity-70"}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-champagne-100 px-5 py-2.5">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-mono text-xs text-charcoal-400">#{i + 1}</span>
                    <span className="font-medium text-charcoal-800">{r.label || "New field"}</span>
                    {!r.active && <Badge>Inactive</Badge>}
                    {!r.persisted && <Badge tone="wine">New</Badge>}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${r.label} up`}>
                      ↑
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label={`Move ${r.label} down`}>
                      ↓
                    </Button>
                    {!r.persisted && (
                      <Button size="sm" variant="ghost" icon="trash" onClick={() => removeRow(i)} aria-label="Remove field">
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
                  <TextField
                    label="Label"
                    value={r.label}
                    onChange={(e) => update(i, { label: e.target.value, ...(r.persisted ? {} : { fieldKey: slug(e.target.value) }) })}
                    error={err(i, "label")}
                    maxLength={80}
                    required
                  />
                  <TextField
                    label="Field key"
                    value={r.fieldKey}
                    onChange={(e) => update(i, { fieldKey: e.target.value.toLowerCase() })}
                    error={err(i, "fieldKey")}
                    hint={r.persisted ? "Locked to protect existing measurements." : undefined}
                    disabled={r.persisted}
                    maxLength={40}
                    required
                  />
                  <SelectField
                    label="Type"
                    value={r.dataType}
                    onChange={(e) => update(i, { dataType: e.target.value as DataType })}
                    error={err(i, "dataType")}
                    hint={r.persisted ? "Type can't change once saved." : undefined}
                    disabled={r.persisted}
                  >
                    {DATA_TYPES.map((d) => (
                      <option key={d} value={d}>
                        {DATA_TYPE_LABELS[d]}
                      </option>
                    ))}
                  </SelectField>
                  {numeric && (
                    <>
                      <TextField
                        label={r.dataType === "LENGTH" ? "Minimum (cm)" : "Minimum"}
                        inputMode="decimal"
                        value={r.minValue}
                        onChange={(e) => update(i, { minValue: e.target.value })}
                        error={err(i, "minValue")}
                      />
                      <TextField
                        label={r.dataType === "LENGTH" ? "Maximum (cm)" : "Maximum"}
                        inputMode="decimal"
                        value={r.maxValue}
                        onChange={(e) => update(i, { maxValue: e.target.value })}
                        error={err(i, "maxValue")}
                      />
                    </>
                  )}
                  <div className="flex flex-col justify-center gap-2 sm:col-span-2">
                    <CheckboxField label="Required when recording" checked={r.required} onChange={(e) => update(i, { required: e.target.checked })} />
                    <CheckboxField
                      label="Field is active"
                      description={r.persisted ? "Inactive fields are hidden from new versions; past values are kept." : undefined}
                      checked={r.active}
                      onChange={(e) => update(i, { active: e.target.checked })}
                    />
                  </div>
                </div>
                {r.dataType === "CHOICE" && (
                  <div className="border-t border-champagne-100 px-5 py-4">
                    <p className="mb-2 text-sm font-medium text-charcoal-700">Options</p>
                    {err(i, "choices") && <p className="mb-2 text-xs text-danger-600" role="alert">{err(i, "choices")}</p>}
                    <ul className="space-y-3">
                      {r.choices.map((c, j) => (
                        <li key={j} className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]">
                          <TextField
                            label="Value code"
                            value={c.value}
                            onChange={(e) => update(i, { choices: r.choices.map((x, k) => (k === j ? { ...x, value: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "") } : x)) })}
                            error={err(i, `choices[${j}].value`)}
                            maxLength={40}
                          />
                          <TextField
                            label="Label"
                            value={c.label}
                            onChange={(e) => update(i, { choices: r.choices.map((x, k) => (k === j ? { ...x, label: e.target.value } : x)) })}
                            error={err(i, `choices[${j}].label`)}
                            maxLength={60}
                          />
                          <Button
                            variant="ghost"
                            className="sm:mt-6"
                            onClick={() => update(i, { choices: r.choices.filter((_, k) => k !== j) })}
                            aria-label="Remove option"
                          >
                            <Icon name="trash" size={16} />
                          </Button>
                        </li>
                      ))}
                    </ul>
                    <Button size="sm" variant="secondary" icon="plus" className="mt-3" onClick={() => update(i, { choices: [...r.choices, { value: "", label: "" }] })}>
                      Add option
                    </Button>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>
      <div className="mt-4 flex flex-wrap justify-between gap-3">
        <Button variant="secondary" icon="plus" onClick={addRow}>
          Add measurement field
        </Button>
        <Button onClick={submit} loading={saving} disabled={!dirty}>
          Save template
        </Button>
      </div>
    </>
  );
}
