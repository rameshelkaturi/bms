"use client";

import { useState } from "react";
import { useDeleteAddressMutation, useSaveAddressMutation } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import type { Address, AddressInput, Customer } from "@/lib/types";
import { Alert, Badge, Card, EmptyState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toaster";
import { AddressFields, emptyAddress, trimAddress, validateAddress } from "./AddressFields";

export function AddressesCard({ customer, canManage }: { customer: Customer; canManage: boolean }) {
  const toast = useToast();
  const [editing, setEditing] = useState<{ address?: Address; value: AddressInput }>();
  const [deleting, setDeleting] = useState<Address>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [save, { isLoading: saving }] = useSaveAddressMutation();
  const [remove, { isLoading: removing }] = useDeleteAddressMutation();
  const editable = canManage && customer.active;

  const open = (address?: Address) => {
    setErrors({});
    setFormError(undefined);
    setEditing({
      address,
      value: address
        ? {
            label: address.label,
            line1: address.line1,
            line2: address.line2 ?? "",
            city: address.city,
            state: address.state,
            postalCode: address.postalCode,
            defaultAddress: address.defaultAddress,
          }
        : { ...emptyAddress(), defaultAddress: customer.addresses.length === 0 },
    });
  };

  const submit = async () => {
    if (!editing) return;
    const local = validateAddress(editing.value);
    setErrors(local);
    if (Object.keys(local).length) return;
    try {
      await save({
        customerId: customer.id,
        addressId: editing.address?.id,
        body: { ...trimAddress(editing.value), rowVersion: editing.address?.rowVersion },
      }).unwrap();
      toast.success("Address saved.");
      setEditing(undefined);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await remove({ customerId: customer.id, addressId: deleting.id }).unwrap();
      toast.success("Address removed.");
    } catch (err) {
      toast.error(errorMessage(err));
    }
    setDeleting(undefined);
  };

  return (
    <Card
      title="Addresses"
      actions={
        editable && (
          <Button size="sm" variant="secondary" icon="plus" onClick={() => open()}>
            Add address
          </Button>
        )
      }
    >
      {customer.addresses.length === 0 ? (
        <EmptyState icon="info" title="No addresses saved" />
      ) : (
        <ul className="divide-y divide-champagne-100">
          {customer.addresses.map((a) => (
            <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
              <div className="min-w-0 text-sm">
                <p className="flex items-center gap-2 font-medium text-charcoal-800">
                  {a.label}
                  {a.defaultAddress && <Badge tone="wine">Default</Badge>}
                </p>
                <address className="mt-1 not-italic leading-relaxed text-charcoal-600">
                  {a.line1}
                  {a.line2 && <>, {a.line2}</>}
                  <br />
                  {a.city}, {a.state} – {a.postalCode}
                </address>
              </div>
              {editable && (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" icon="edit" onClick={() => open(a)} aria-label={`Edit address ${a.label}`}>
                    Edit
                  </Button>
                  <Button size="sm" variant="ghost" icon="trash" onClick={() => setDeleting(a)} aria-label={`Delete address ${a.label}`}>
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={!!editing}
        onClose={() => setEditing(undefined)}
        title={editing?.address ? "Edit address" : "Add address"}
        onSubmit={submit}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(undefined)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Save
            </Button>
          </>
        }
      >
        {formError && (
          <div className="mb-4">
            <Alert tone="danger">{formError}</Alert>
          </div>
        )}
        {editing && <AddressFields value={editing.value} onChange={(value) => setEditing({ ...editing, value })} errors={errors} />}
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        title="Remove address?"
        message={`Remove the address "${deleting?.label ?? ""}"? This can't be undone.`}
        confirmLabel="Delete"
        danger
        loading={removing}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(undefined)}
      />
    </Card>
  );
}
