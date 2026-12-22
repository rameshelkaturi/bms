"use client";

import { useMemo, useState } from "react";
import { useCreateVersionMutation } from "@/lib/api";
import { errorMessage, fieldErrors, toProblem } from "@/lib/errors";
import { todayIso } from "@/lib/format";
import type { LengthUnit, ProfileDetail, TemplateField } from "@/lib/types";
import { Alert, Card } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { SegmentedControl, TextAreaField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { displayValue } from "./display";
import { activeFields as sortActive, convertDraft, draftFrom, draftToValues, validateDraft, type Draft } from "./fieldDraft";
import { MeasurementFields } from "./MeasurementFields";

export function VersionForm({
  detail,
  fields,
  onDone,
  onCancel,
}: {
  detail: ProfileDetail;
  fields: TemplateField[];
  onDone: (versionNo: number) => void;
  onCancel: () => void;
}) {
  const toast = useToast();
  const [latest] = useState(detail.latest);
  const activeFields = useMemo(() => sortActive(fields), [fields]);
  const [unit, setUnit] = useState<LengthUnit>(latest?.unit ?? "IN");
  const [draft, setDraft] = useState<Draft>(() => draftFrom(activeFields, latest?.values, latest?.unit ?? "IN"));
  const [effectiveDate, setEffectiveDate] = useState(todayIso());
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const [create, { isLoading }] = useCreateVersionMutation();
  // Fixed at mount: if someone saves a newer version meanwhile, the server must still report VERSION_CONFLICT.
  const [baseVersionNo] = useState(detail.profile.latestVersionNo);

  const changeUnit = (next: LengthUnit) => {
    if (next === unit) return;
    setDraft(convertDraft(draft, activeFields, unit, next));
    setUnit(next);
  };

  const validate = () => {
    const e = validateDraft(activeFields, draft, unit);
    if (effectiveDate > todayIso()) e.effectiveDate = "The date can't be in the future.";
    if (!effectiveDate) e.effectiveDate = "This field is required.";
    return e;
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    const local = validate();
    setErrors(local);
    setFormError(undefined);
    setConflict(false);
    if (Object.keys(local).length) {
      setFormError(local["values.values"] ?? "Please correct the highlighted fields.");
      return;
    }
    try {
      const created = await create({
        profileId: detail.profile.id,
        customerId: detail.profile.customerId,
        body: { basedOnVersionNo: baseVersionNo, unit, effectiveDate, notes: notes.trim() || undefined, values: draftToValues(activeFields, draft) },
      }).unwrap();
      toast.success(`Version ${created.versionNo} saved.`);
      onDone(created.versionNo);
    } catch (err) {
      const problem = toProblem(err);
      if (problem.code === "VERSION_CONFLICT") {
        setConflict(true);
        return;
      }
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(fe["values.values"] ?? (Object.keys(fe).length ? "Please correct the highlighted fields." : errorMessage(err)));
    }
  };

  const previous = (f: TemplateField) => {
    const v = latest?.values.find((x) => x.fieldKey === f.fieldKey);
    return v ? `Last: ${displayValue(v, unit, f.choices)}` : undefined;
  };

  return (
    <form onSubmit={submit} noValidate>
      <Card
        title={latest ? `Record version ${baseVersionNo + 1}` : "Record measurements"}
        actions={
          <SegmentedControl
            label="Entry unit"
            value={unit}
            onChange={changeUnit}
            options={[
              { value: "IN", label: "Inches" },
              { value: "CM", label: "Centimetres" },
            ]}
          />
        }
      >
        <div className="space-y-5 p-5">
          {latest && <Alert tone="info">{`Values are pre-filled from version ${latest.versionNo}. Update only what has changed.`}</Alert>}
          {conflict && (
            <Alert tone="danger">
              <p>Someone recorded a newer version while you were editing. Review the latest values before saving again.</p>
              <Button size="sm" variant="secondary" className="mt-2" onClick={onCancel}>
                Review the latest version
              </Button>
            </Alert>
          )}
          {formError && <Alert tone="danger">{formError}</Alert>}
          <MeasurementFields fields={activeFields} draft={draft} onChange={setDraft} unit={unit} errors={errors} hintFor={previous} />
          <div className="grid gap-4 border-t border-champagne-100 pt-5 sm:grid-cols-[220px_1fr]">
            <TextField
              label="Measured on"
              type="date"
              value={effectiveDate}
              max={todayIso()}
              onChange={(e) => setEffectiveDate(e.target.value)}
              error={errors.effectiveDate}
              required
            />
            <TextAreaField label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} error={errors.notes} maxLength={2000} rows={2} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-champagne-100 bg-champagne-50/60 px-5 py-3">
          <p className="text-xs text-charcoal-500">{"Saved versions can't be edited. Record a new version to make changes."}</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" loading={isLoading}>
              Save version
            </Button>
          </div>
        </div>
      </Card>
    </form>
  );
}
