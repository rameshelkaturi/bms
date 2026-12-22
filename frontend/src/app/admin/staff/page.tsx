"use client";

import { useState } from "react";
import { useCreateStaffMutation, useResetStaffPasswordMutation, useRolesQuery, useStaffListQuery, useUpdateStaffMutation } from "@/lib/api";
import { useCan, useMe } from "@/lib/auth";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { formatDateTime } from "@/lib/format";
import type { Staff } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader, Pagination } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { CheckboxField, SelectField, TextField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { ROLE_LABELS } from "@/lib/labels";

interface StaffForm {
  email: string;
  fullName: string;
  phone: string;
  role: string;
  active: boolean;
  temporaryPassword: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function StaffPage() {
  const toast = useToast();
  const me = useMe();
  const canView = useCan("STAFF_VIEW");
  const canManage = useCan("STAFF_MANAGE");
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [active, setActive] = useState<"" | "true" | "false">("true");
  const [page, setPage] = useState(0);
  const { data, error, isLoading, isFetching, refetch } = useStaffListQuery(
    { q: q.trim() || undefined, role: role || undefined, active: active === "" ? undefined : active === "true", page },
    { skip: !canView },
  );
  const { data: matrix } = useRolesQuery(undefined, { skip: !canView });
  const [editing, setEditing] = useState<{ staff?: Staff; form: StaffForm }>();
  const [resetting, setResetting] = useState<Staff>();
  const [tempPassword, setTempPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [create, { isLoading: creating }] = useCreateStaffMutation();
  const [update, { isLoading: updating }] = useUpdateStaffMutation();
  const [reset, { isLoading: resettingBusy }] = useResetStaffPasswordMutation();

  if (!canView) {
    return (
      <>
        <PageHeader title="Staff" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const roleName = (code: string) => {
    const r = matrix?.roles.find((x) => x.code === code);
    return r ? r.name : ROLE_LABELS[code] ?? code;
  };

  const open = (staff?: Staff) => {
    setErrors({});
    setFormError(undefined);
    setEditing({
      staff,
      form: staff
        ? { email: staff.email, fullName: staff.fullName, phone: staff.phone ?? "", role: staff.role, active: staff.active, temporaryPassword: "" }
        : { email: "", fullName: "", phone: "", role: "DESIGNER", active: true, temporaryPassword: "" },
    });
  };

  const submit = async () => {
    if (!editing) return;
    const f = editing.form;
    const local: Record<string, string> = {};
    if (!EMAIL_RE.test(f.email.trim())) local.email = "Enter a valid email address.";
    if (!f.fullName.trim()) local.fullName = "This field is required.";
    if (!editing.staff && f.temporaryPassword.length < 12) local.temporaryPassword = "Use at least 12 characters.";
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      const common = { email: f.email.trim(), fullName: f.fullName.trim(), phone: f.phone.trim() || undefined, role: f.role };
      if (editing.staff) {
        await update({ id: editing.staff.id, body: { ...common, active: f.active, rowVersion: editing.staff.rowVersion } }).unwrap();
      } else {
        await create({ ...common, temporaryPassword: f.temporaryPassword }).unwrap();
      }
      toast.success("Staff member saved.");
      setEditing(undefined);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  const submitReset = async () => {
    if (!resetting) return;
    if (tempPassword.length < 12) {
      setErrors({ temporaryPassword: "Use at least 12 characters." });
      return;
    }
    try {
      await reset({ id: resetting.id, temporaryPassword: tempPassword }).unwrap();
      toast.success(`Temporary password set for ${resetting.fullName}. They'll be asked to change it at next sign-in.`);
      setResetting(undefined);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) toast.error(errorMessage(err));
    }
  };

  const setForm = (patch: Partial<StaffForm>) => editing && setEditing({ ...editing, form: { ...editing.form, ...patch } });
  const isSelf = editing?.staff?.id === me?.id;

  return (
    <>
      <PageHeader
        title="Staff"
        description="Manage who can sign in and what they can do."
        actions={canManage && <Button icon="plus" onClick={() => open()}>Add staff member</Button>}
      />
      <Card>
        <div className="grid gap-3 border-b border-champagne-100 p-4 md:grid-cols-[1fr_auto_auto]">
          <TextField
            label={<span className="sr-only">Search by name or email</span>}
            type="search"
            placeholder="Search by name or email"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
          />
          <SelectField label={<span className="sr-only">Role</span>} value={role} onChange={(e) => { setRole(e.target.value); setPage(0); }}>
            <option value="">All roles</option>
            {matrix?.roles.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </SelectField>
          <SelectField label={<span className="sr-only">Status</span>} value={active} onChange={(e) => { setActive(e.target.value as typeof active); setPage(0); }}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
            <option value="">All</option>
          </SelectField>
        </div>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : data.items.length === 0 ? (
          <EmptyState icon="staff" title="No staff members match these filters" />
        ) : (
          <div className={`overflow-x-auto ${isFetching ? "opacity-60" : ""}`}>
            <table className="w-full text-sm">
              <caption className="sr-only">Staff</caption>
              <thead className="bg-champagne-50/70 text-left text-xs uppercase tracking-wide text-charcoal-500">
                <tr>
                  <th scope="col" className="px-5 py-3 font-medium">Name</th>
                  <th scope="col" className="px-5 py-3 font-medium">Role</th>
                  <th scope="col" className="px-5 py-3 font-medium">Last sign-in</th>
                  <th scope="col" className="px-5 py-3 font-medium">Status</th>
                  {canManage && (
                    <th scope="col" className="px-5 py-3 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-champagne-100">
                {data.items.map((s) => (
                  <tr key={s.id} className="hover:bg-champagne-50/60">
                    <td className="px-5 py-3">
                      <span className="block font-medium text-charcoal-800">
                        {s.fullName}
                        {s.id === me?.id && <span className="ml-2 text-xs font-normal text-charcoal-400">(you)</span>}
                      </span>
                      <span className="block text-xs text-charcoal-400">{s.email}</span>
                    </td>
                    <td className="px-5 py-3">{roleName(s.role)}</td>
                    <td className="px-5 py-3 text-charcoal-600">{s.lastLoginAt ? formatDateTime(s.lastLoginAt) : "Never"}</td>
                    <td className="px-5 py-3">
                      <span className="flex flex-wrap gap-1">
                        <Badge tone={s.active ? "success" : "neutral"}>{s.active ? "Active" : "Inactive"}</Badge>
                        {s.mustChangePassword && <Badge tone="warning">Password change pending</Badge>}
                      </span>
                    </td>
                    {canManage && (
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" icon="edit" onClick={() => open(s)} aria-label={`Edit ${s.fullName}`}>
                            Edit
                          </Button>
                          {s.id !== me?.id && (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setErrors({});
                                setTempPassword("");
                                setResetting(s);
                              }}
                            >
                              Reset password
                            </Button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={setPage} />
          </div>
        )}
      </Card>

      <Dialog
        open={!!editing}
        onClose={() => setEditing(undefined)}
        title={editing?.staff ? "Edit staff member" : "Add staff member"}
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
            <TextField label="Full name" value={editing.form.fullName} onChange={(e) => setForm({ fullName: e.target.value })} error={errors.fullName} maxLength={120} required />
            <TextField label="Email" type="email" value={editing.form.email} onChange={(e) => setForm({ email: e.target.value })} error={errors.email} maxLength={254} required autoComplete="off" />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField label="Phone" type="tel" value={editing.form.phone} onChange={(e) => setForm({ phone: e.target.value })} error={errors.phone} maxLength={20} />
              <SelectField
                label="Role"
                value={editing.form.role}
                onChange={(e) => setForm({ role: e.target.value })}
                error={errors.role}
                disabled={isSelf}
                hint={isSelf ? "You can't change your own role." : undefined}
                required
              >
                {matrix?.roles.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name}
                  </option>
                ))}
              </SelectField>
            </div>
            {editing.staff ? (
              !isSelf && (
                <CheckboxField label="Account is active" description="Deactivating signs the person out of every device immediately." checked={editing.form.active} onChange={(e) => setForm({ active: e.target.checked })} />
              )
            ) : (
              <TextField
                label="Temporary password"
                type="password"
                autoComplete="new-password"
                value={editing.form.temporaryPassword}
                onChange={(e) => setForm({ temporaryPassword: e.target.value })}
                error={errors.temporaryPassword}
                hint="Share it privately. They must change it at first sign-in."
                required
              />
            )}
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!resetting}
        onClose={() => setResetting(undefined)}
        title="Reset password"
        description={resetting && `Set a temporary password for ${resetting.fullName}. Their current sessions will be ended.`}
        onSubmit={submitReset}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetting(undefined)}>
              Cancel
            </Button>
            <Button type="submit" loading={resettingBusy}>
              Reset password
            </Button>
          </>
        }
      >
        <TextField
          label="Temporary password"
          type="password"
          autoComplete="new-password"
          value={tempPassword}
          onChange={(e) => setTempPassword(e.target.value)}
          error={errors.temporaryPassword}
          hint="Share it privately. They must change it at first sign-in."
          required
        />
      </Dialog>
    </>
  );
}
