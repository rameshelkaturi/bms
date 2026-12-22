"use client";

import { useState } from "react";
import { useRolesQuery, useUpdateRolePermissionsMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import type { Permission } from "@/lib/types";
import { Alert, Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toaster";
import { MODULE_LABELS, PERMISSION_LABELS } from "@/lib/labels";

export default function RolesPage() {
  const toast = useToast();
  const allowed = useCan("ROLE_MANAGE");
  const { data, error, isLoading, refetch } = useRolesQuery(undefined, { skip: !allowed });
  const [draft, setDraft] = useState<Record<string, Set<Permission>>>({});
  const [save, { isLoading: saving }] = useUpdateRolePermissionsMutation();
  const [savingRole, setSavingRole] = useState<string>();

  const [loaded, setLoaded] = useState<typeof data>();
  if (data !== loaded) {
    setLoaded(data);
    if (data) setDraft(Object.fromEntries(data.roles.map((r) => [r.code, new Set(r.permissions)])));
  }
  const draftReady = !!data && data.roles.every((r) => draft[r.code]);

  if (!allowed) {
    return (
      <>
        <PageHeader title="Roles & permissions" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !data) return <ErrorState error={error} onRetry={refetch} />;
  if (!draftReady) return <LoadingState />;

  const toggle = (role: string, p: Permission) => {
    const next = new Set(draft[role]);
    if (next.has(p)) next.delete(p);
    else next.add(p);
    setDraft({ ...draft, [role]: next });
  };
  const changed = (role: string) => {
    const original = data.roles.find((r) => r.code === role)?.permissions ?? [];
    const current = draft[role] ?? new Set();
    return original.length !== current.size || original.some((p) => !current.has(p));
  };
  const saveRole = async (role: string) => {
    setSavingRole(role);
    try {
      await save({ code: role, permissions: [...(draft[role] ?? [])] }).unwrap();
      toast.success("Role permissions saved.");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setSavingRole(undefined);
  };

  const modules = [...new Set(data.permissions.map((p) => p.module))];

  return (
    <>
      <PageHeader title="Roles & permissions" description="Control what each role can see and change." />
      <div className="mb-5">
        <Alert tone="info">{"Permission changes take effect on the staff member's next request — no sign-out needed. The Owner role is locked, and owner-only permissions can't be delegated."}</Alert>
      </div>
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Roles &amp; permissions</caption>
            <thead className="bg-champagne-50/70 text-xs uppercase tracking-wide text-charcoal-500">
              <tr>
                <th scope="col" className="px-5 py-3 text-left font-medium">Permission</th>
                {data.roles.map((r) => (
                  <th key={r.code} scope="col" className="px-4 py-3 text-center font-medium">
                    {r.name}
                    {r.systemLocked && (
                      <span className="mt-1 block">
                        <Badge>Locked</Badge>
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            {modules.map((m) => (
              <tbody key={m} className="divide-y divide-champagne-100 border-t border-champagne-200">
                <tr>
                  <th colSpan={data.roles.length + 1} scope="colgroup" className="bg-champagne-50/40 px-5 py-2 text-left text-xs font-semibold uppercase tracking-wide text-wine-700">
                    {MODULE_LABELS[m] ?? m}
                  </th>
                </tr>
                {data.permissions
                  .filter((p) => p.module === m)
                  .map((p) => (
                    <tr key={p.code}>
                      <th scope="row" className="px-5 py-2.5 text-left font-normal">
                        <span className="block text-charcoal-800">{PERMISSION_LABELS[p.code] ?? p.code}</span>
                        {p.ownerOnly && <span className="text-xs text-charcoal-400">Owner only</span>}
                      </th>
                      {data.roles.map((r) => {
                        const disabled = r.systemLocked || p.ownerOnly;
                        const label = `${r.name}: ${PERMISSION_LABELS[p.code] ?? p.code}`;
                        return (
                          <td key={r.code} className="px-4 py-2.5 text-center">
                            <input
                              type="checkbox"
                              aria-label={label}
                              className="h-4 w-4 accent-wine-700 disabled:opacity-50"
                              checked={draft[r.code]?.has(p.code) ?? false}
                              disabled={disabled}
                              onChange={() => toggle(r.code, p.code)}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
              </tbody>
            ))}
            <tfoot className="border-t border-champagne-200 bg-champagne-50/60">
              <tr>
                <td className="px-5 py-3" />
                {data.roles.map((r) => (
                  <td key={r.code} className="px-4 py-3 text-center">
                    {!r.systemLocked && (
                      <Button size="sm" disabled={!changed(r.code)} loading={saving && savingRole === r.code} onClick={() => saveRole(r.code)}>
                        Save
                      </Button>
                    )}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>
    </>
  );
}
