"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  useCreateProfileMutation,
  useCreateVersionMutation,
  useCustomerProfilesQuery,
  useLazyVersionQuery,
  useTemplateQuery,
  useVersionQuery,
} from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { formatDate, todayIso } from "@/lib/format";
import type { LengthUnit, MeasurementInput, MeasurementProfile, TemplateField } from "@/lib/types";
import { Alert, LoadingState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SegmentedControl, SelectField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { displayValue } from "@/components/measurements/display";
import { activeFields, convertDraft, draftFrom, draftToValues, validateDraft, type Draft } from "@/components/measurements/fieldDraft";
import { MeasurementFields } from "@/components/measurements/MeasurementFields";

/** How a garment gets its measurements: a saved customer version, order-only values, or none. */
export interface MeasurementChoice {
  mode: "" | "PROFILE" | "ORDER_ONLY" | "NONE";
  /** PROFILE: the saved profile to copy. */
  profileId?: number;
  /** PROFILE: version to copy; undefined means the latest. */
  versionNo?: number;
  /** ORDER_ONLY: the saved version the typed values were loaded from, if any. */
  baseProfileId?: number;
  baseVersionNo?: number;
  unit: LengthUnit;
  draft: Draft;
  /** Active template fields, attached by the chooser so callers can validate without loading the template. */
  fields?: TemplateField[];
}

export const EMPTY_CHOICE: MeasurementChoice = { mode: "", unit: "IN", draft: {} };

function hasValues(draft: Draft) {
  return Object.values(draft).some((v) => v.trim() !== "");
}

export function validateChoice(choice: MeasurementChoice, required: boolean): Record<string, string> {
  if (choice.mode === "") return required ? { mode: "Choose how to take measurements for this garment." } : {};
  if (choice.mode === "PROFILE" && !choice.profileId) return { profileId: "Choose a saved measurement profile." };
  if (choice.mode === "ORDER_ONLY") return validateDraft(choice.fields ?? [], choice.draft, choice.unit);
  return {};
}

export function toMeasurementInput(choice: MeasurementChoice): { measurement?: MeasurementInput; measurementsNotRequired: boolean } {
  switch (choice.mode) {
    case "PROFILE":
      return { measurement: { source: "PROFILE_VERSION", profileId: choice.profileId, versionNo: choice.versionNo }, measurementsNotRequired: false };
    case "ORDER_ONLY":
      return {
        measurement: {
          source: "ORDER_ONLY",
          profileId: choice.baseProfileId,
          versionNo: choice.baseProfileId ? choice.baseVersionNo : undefined,
          unit: choice.unit,
          values: draftToValues(choice.fields ?? [], choice.draft),
        },
        measurementsNotRequired: false,
      };
    case "NONE":
      return { measurementsNotRequired: true };
    default:
      return { measurementsNotRequired: false };
  }
}

function versionLabel(p: MeasurementProfile) {
  return `${p.label} · V${p.latestVersionNo}${p.latestVersion ? ` · ${formatDate(p.latestVersion.effectiveDate)}` : ""}`;
}

function VersionPreview({ profileId, versionNo, fields }: { profileId: number; versionNo: number; fields: TemplateField[] }) {
  const { data, isLoading, error } = useVersionQuery({ profileId, versionNo });
  if (isLoading) return <LoadingState />;
  if (!data) return <Alert tone="danger">{errorMessage(error)}</Alert>;
  const values = [...data.values].sort((a, b) => a.displayOrder - b.displayOrder);
  return (
    <div className="rounded-lg border border-champagne-200 bg-champagne-50/50">
      <p className="border-b border-champagne-100 px-3 py-2 text-xs text-charcoal-500">
        {`Version ${data.versionNo} · measured ${formatDate(data.effectiveDate)} · ${data.capturedByName}`}
      </p>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 p-3 text-sm sm:grid-cols-3">
        {values.map((v) => (
          <div key={v.fieldKey}>
            <dt className="text-xs text-charcoal-500">{v.label}</dt>
            <dd className="font-medium tabular-nums text-charcoal-800">{displayValue(v, data.unit, fields.find((f) => f.fieldKey === v.fieldKey)?.choices)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Saves a new version to the customer's reusable profile. Used only when staff explicitly choose to (MR-07). */
function RecordDialog({
  customerId,
  garmentTypeId,
  garmentName,
  profiles,
  fields,
  onClose,
  onSaved,
}: {
  customerId: number;
  garmentTypeId: number;
  garmentName: string;
  profiles: MeasurementProfile[];
  fields: TemplateField[];
  onClose: () => void;
  onSaved: (profileId: number, versionNo: number) => void;
}) {
  const toast = useToast();
  const sorted = useMemo(() => activeFields(fields), [fields]);
  const initial = profiles.find((p) => p.latestVersionNo > 0) ?? profiles[0];
  const [target, setTarget] = useState<string>(initial ? String(initial.id) : "new");
  const [label, setLabel] = useState("Regular fit");
  const [unit, setUnit] = useState<LengthUnit>("IN");
  const [draft, setDraft] = useState<Draft>(() => draftFrom(sorted, undefined, "IN"));
  // A new version is a complete set, so start from the latest saved values of the target profile.
  const needsPrefill = !!initial && initial.latestVersionNo > 0;
  const { data: initialVersion, isError: prefillFailed } = useVersionQuery(
    { profileId: initial?.id ?? 0, versionNo: initial?.latestVersionNo ?? 0 },
    { skip: !needsPrefill },
  );
  const [prefilled, setPrefilled] = useState(!needsPrefill);
  const [prefillWarning, setPrefillWarning] = useState(false);
  if (!prefilled && (initialVersion || prefillFailed)) {
    setPrefilled(true);
    if (initialVersion) {
      setUnit(initialVersion.unit);
      setDraft(draftFrom(sorted, initialVersion.values, initialVersion.unit));
    } else {
      setPrefillWarning(true);
    }
  }
  const currentTarget = useRef(target);
  const [loadingTarget, setLoadingTarget] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [loadVersion] = useLazyVersionQuery();
  const [createProfile, { isLoading: creating }] = useCreateProfileMutation();
  const [createVersion, { isLoading: saving }] = useCreateVersionMutation();

  const chooseTarget = async (next: string) => {
    setTarget(next);
    currentTarget.current = next;
    setPrefilled(true);
    setPrefillWarning(false);
    const profile = profiles.find((p) => String(p.id) === next);
    if (profile && profile.latestVersionNo > 0) {
      setLoadingTarget(true);
      const version = await loadVersion({ profileId: profile.id, versionNo: profile.latestVersionNo }).unwrap().catch(() => undefined);
      // Ignore a late response if the user has picked another target meanwhile.
      if (currentTarget.current !== next) return;
      setLoadingTarget(false);
      if (version) {
        setUnit(version.unit);
        setDraft(draftFrom(sorted, version.values, version.unit));
      } else {
        setPrefillWarning(true);
      }
    } else {
      setLoadingTarget(false);
      setDraft(draftFrom(sorted, undefined, unit));
    }
  };

  const submit = async () => {
    const local = validateDraft(sorted, draft, unit);
    if (target === "new" && !label.trim()) local.label = "This field is required.";
    setErrors(local);
    setFormError(local["values.values"]);
    if (Object.keys(local).length) return;
    try {
      let profileId = Number(target);
      let basedOn = profiles.find((p) => p.id === profileId)?.latestVersionNo ?? 0;
      if (target === "new") {
        const created = await createProfile({ customerId, body: { garmentTypeId, label: label.trim() } }).unwrap();
        profileId = created.id;
        basedOn = 0;
      }
      const version = await createVersion({
        profileId,
        customerId,
        body: { basedOnVersionNo: basedOn, unit, effectiveDate: todayIso(), values: draftToValues(sorted, draft) },
      }).unwrap();
      toast.success(`Measurements saved to the customer's profile as version ${version.versionNo}.`);
      onSaved(profileId, version.versionNo);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? "Please correct the highlighted fields." : errorMessage(err));
    }
  };

  return (
    <Dialog
      open
      wide
      onClose={onClose}
      title={`Record ${garmentName} measurements`}
      description="These measurements are saved to the customer's profile and can be reused in future orders."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={creating || saving} disabled={!prefilled || loadingTarget}>
            Save to profile &amp; use
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {formError && <Alert tone="danger">{formError}</Alert>}
        {prefillWarning && (
          <Alert tone="warning">{"The latest saved values couldn't be loaded. Enter every measurement, or close and try again."}</Alert>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField label="Save to" value={target} onChange={(e) => chooseTarget(e.target.value)}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.label} (new version)`}
              </option>
            ))}
            <option value="new">New profile</option>
          </SelectField>
          {target === "new" && <TextField label="Profile name" value={label} onChange={(e) => setLabel(e.target.value)} error={errors.label} maxLength={80} required />}
        </div>
        <SegmentedControl
          label="Entry unit"
          value={unit}
          onChange={(next) => {
            setDraft(convertDraft(draft, sorted, unit, next));
            setUnit(next);
          }}
          options={[
            { value: "IN", label: "Inches" },
            { value: "CM", label: "Centimetres" },
          ]}
        />
        <MeasurementFields fields={sorted} draft={draft} onChange={setDraft} unit={unit} errors={errors} idPrefix="record" />
      </div>
    </Dialog>
  );
}

export function MeasurementChooser({
  customerId,
  garmentTypeId,
  garmentName,
  value,
  onChange: emit,
  errors,
  canRecord,
  idPrefix,
}: {
  customerId: number;
  garmentTypeId: number;
  garmentName: string;
  value: MeasurementChoice;
  onChange: (choice: MeasurementChoice) => void;
  errors: Record<string, string>;
  canRecord: boolean;
  idPrefix: string;
}) {
  const { data: allProfiles, isLoading: profilesLoading } = useCustomerProfilesQuery(customerId);
  const { data: template } = useTemplateQuery({ garmentTypeId });
  const fields = useMemo(() => activeFields(template?.fields ?? []), [template]);
  const onChange = (choice: MeasurementChoice) => emit({ ...choice, fields });
  const forGarment = (allProfiles ?? []).filter((p) => p.garmentTypeId === garmentTypeId && p.active);
  const usable = forGarment.filter((p) => p.latestVersionNo > 0);
  const [loadVersion] = useLazyVersionQuery();
  const [recording, setRecording] = useState(false);

  const selected = usable.find((p) => p.id === value.profileId);
  // The version shown in the Saved preview; reused (already cached) when switching to order-only values.
  // currentData is only ever the response for the arguments below, never a previous profile's version.
  const { currentData: selectedVersion } = useVersionQuery(
    { profileId: selected?.id ?? 0, versionNo: value.versionNo ?? selected?.latestVersionNo ?? 0 },
    { skip: value.mode !== "PROFILE" || !selected },
  );
  const latest = useRef(value);
  const requestedBase = useRef("");
  useEffect(() => {
    latest.current = value;
  });

  const setMode = (mode: MeasurementChoice["mode"]) => {
    if (mode === "PROFILE") {
      const only = usable.length === 1 ? usable[0] : undefined;
      onChange({ ...value, mode, profileId: value.profileId ?? only?.id });
    } else if (mode === "ORDER_ONLY") {
      if (hasValues(value.draft)) {
        // Keep what was typed, and the version it was loaded from (if any).
        onChange({ ...value, mode });
      } else if (value.mode === "PROFILE" && selected && selectedVersion && selectedVersion.profileId === selected.id) {
        // Adjust the saved version that was being previewed.
        onChange({
          ...value,
          mode,
          baseProfileId: selected.id,
          baseVersionNo: selectedVersion.versionNo,
          unit: selectedVersion.unit,
          draft: draftFrom(fields, selectedVersion.values, selectedVersion.unit),
        });
      } else {
        onChange({ ...value, mode, baseProfileId: undefined, baseVersionNo: undefined, draft: draftFrom(fields, undefined, value.unit) });
      }
    } else {
      onChange({ ...value, mode });
    }
  };

  /** "Start from" in order-only mode: replaces the typed values with a saved version's values. */
  const startFrom = async (key: string) => {
    requestedBase.current = key;
    const profile = usable.find((p) => String(p.id) === key);
    const version = profile
      ? await loadVersion({ profileId: profile.id, versionNo: profile.latestVersionNo }).unwrap().catch(() => undefined)
      : undefined;
    const now = latest.current;
    // Drop the response if the user moved on or picked another option while it was loading.
    if (now.mode !== "ORDER_ONLY" || requestedBase.current !== key) return;
    if (!profile || !version) {
      onChange({ ...now, baseProfileId: undefined, baseVersionNo: undefined, draft: draftFrom(fields, undefined, now.unit) });
      return;
    }
    onChange({ ...now, baseProfileId: profile.id, baseVersionNo: version.versionNo, unit: version.unit, draft: draftFrom(fields, version.values, version.unit) });
  };

  if (profilesLoading || !template) return <LoadingState label="Loading measurements…" />;

  return (
    <div className="space-y-4">
      <SegmentedControl
        label={`Measurements for ${garmentName}`}
        value={value.mode === "" ? ("" as MeasurementChoice["mode"]) : value.mode}
        onChange={setMode}
        options={[
          { value: "PROFILE", label: "Saved measurements" },
          { value: "ORDER_ONLY", label: "Order-only values" },
          { value: "NONE", label: "Not required" },
        ]}
      />
      {errors.mode && <p className="text-xs text-danger-600" role="alert">{errors.mode}</p>}

      {value.mode === "PROFILE" && (
        <div className="space-y-3">
          {usable.length === 0 ? (
            <Alert tone="info">{`No saved ${garmentName.toLowerCase()} measurements for this customer yet.`}</Alert>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                id={`${idPrefix}-profile`}
                label="Measurement profile"
                value={value.profileId ?? ""}
                onChange={(e) => onChange({ ...value, profileId: Number(e.target.value) || undefined, versionNo: undefined })}
                error={errors.profileId}
                required
              >
                <option value="">Select…</option>
                {usable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {versionLabel(p)}
                  </option>
                ))}
              </SelectField>
              {selected && (
                <SelectField
                  id={`${idPrefix}-version`}
                  label="Version"
                  value={value.versionNo ?? ""}
                  onChange={(e) => onChange({ ...value, versionNo: Number(e.target.value) || undefined })}
                >
                  <option value="">{`Latest (V${selected.latestVersionNo})`}</option>
                  {Array.from({ length: selected.latestVersionNo - 1 }, (_, i) => selected.latestVersionNo - 1 - i).map((n) => (
                    <option key={n} value={n}>{`V${n}`}</option>
                  ))}
                </SelectField>
              )}
            </div>
          )}
          {selected && <VersionPreview profileId={selected.id} versionNo={value.versionNo ?? selected.latestVersionNo} fields={fields} />}
          {canRecord && (
            <Button size="sm" variant="secondary" icon="plus" onClick={() => setRecording(true)}>
              Record new measurements
            </Button>
          )}
        </div>
      )}

      {value.mode === "ORDER_ONLY" && (
        <div className="space-y-4">
          <Alert tone="info">{"These values are saved with this order only. The customer's measurement profile stays unchanged."}</Alert>
          <div className="flex flex-wrap items-end gap-4">
            {usable.length > 0 && (
              <SelectField label="Start from" value={value.baseProfileId ?? ""} onChange={(e) => startFrom(e.target.value)} className="min-w-64">
                <option value="">Blank</option>
                {usable.map((p) => (
                  <option key={p.id} value={p.id}>
                    {versionLabel(p)}
                  </option>
                ))}
              </SelectField>
            )}
            <SegmentedControl
              label="Entry unit"
              value={value.unit}
              onChange={(next) => onChange({ ...value, unit: next, draft: convertDraft(value.draft, fields, value.unit, next) })}
              options={[
                { value: "IN", label: "Inches" },
                { value: "CM", label: "Centimetres" },
              ]}
            />
          </div>
          {errors["values.values"] && <p className="text-xs text-danger-600" role="alert">{errors["values.values"]}</p>}
          <MeasurementFields fields={fields} draft={value.draft} onChange={(draft) => onChange({ ...value, draft })} unit={value.unit} errors={errors} idPrefix={idPrefix} />
        </div>
      )}

      {value.mode === "NONE" && (
        <p className="text-sm text-charcoal-500">The garment will be made without recorded measurements, for example from a sample garment.</p>
      )}

      {recording && (
        <RecordDialog
          customerId={customerId}
          garmentTypeId={garmentTypeId}
          garmentName={garmentName}
          profiles={forGarment}
          fields={template.fields}
          onClose={() => setRecording(false)}
          onSaved={(profileId, versionNo) => {
            setRecording(false);
            onChange({ ...value, mode: "PROFILE", profileId, versionNo });
          }}
        />
      )}
    </div>
  );
}
