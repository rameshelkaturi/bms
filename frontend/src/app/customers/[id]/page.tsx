"use client";

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useCustomerQuery, useSetCustomerStatusMutation, useUpdateCustomerMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, fieldErrors, isConflict } from "@/lib/errors";
import { formatDate, formatDateTime, formatMobile } from "@/lib/format";
import type { Customer } from "@/lib/types";
import { Alert, Badge, Card, DescriptionList, EmptyState, ErrorState, LoadingState, PageHeader, Tabs } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { TextAreaField } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";
import { AddressesCard } from "@/components/customers/AddressesCard";
import { ActivityTimeline } from "@/components/customers/ActivityTimeline";
import { CustomerFormFields, formFromCustomer, toCustomerInput, validateCustomer } from "@/components/customers/CustomerForm";
import { DesignPreferencesPanel } from "@/components/customers/DesignPreferencesPanel";
import { FilesPanel } from "@/components/customers/FilesPanel";
import { PaymentsPanel } from "@/components/customers/PaymentsPanel";
import { ProfilesPanel } from "@/components/measurements/ProfilesPanel";
import { CustomerOrders } from "@/components/orders/CustomerOrders";
import { CHANNEL_LABELS, CUSTOMER_LANGUAGE_LABELS, SOURCE_LABELS } from "@/lib/labels";

type Tab = "overview" | "measurements" | "orders" | "design" | "payments" | "attachments" | "activity";

function EditCustomerDialog({ customer, open, onClose }: { customer: Customer; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState(() => formFromCustomer(customer));
  // The version the draft was based on; a refetch after STALE_RECORD must not silently rebase the draft.
  const [baseVersion] = useState(customer.rowVersion);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [update, { isLoading }] = useUpdateCustomerMutation();

  const submit = async () => {
    const local = validateCustomer(form);
    setErrors(local);
    setFormError(undefined);
    if (Object.keys(local).length) return;
    try {
      await update({ id: customer.id, body: toCustomerInput(form, baseVersion) }).unwrap();
      toast.success("Customer details saved.");
      onClose();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? "Please correct the highlighted fields." : errorMessage(err));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit customer"
      wide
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
      {formError && (
        <div className="mb-4">
          <Alert tone="danger">{formError}</Alert>
        </div>
      )}
      <CustomerFormFields value={form} onChange={setForm} errors={errors} excludeId={customer.id} />
    </Dialog>
  );
}

function CustomerView() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const search = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const canManage = useCan("CUSTOMER_MANAGE");
  const canMeasure = useCan("MEASUREMENT_VIEW");
  const canManageMeasurements = useCan("MEASUREMENT_MANAGE");
  const canView = useCan("CUSTOMER_VIEW");
  const canViewOrders = useCan("ORDER_VIEW");
  const canCreateOrders = useCan("ORDER_MANAGE");
  const { data: customer, error, isLoading, refetch } = useCustomerQuery(id, { skip: !canView || !Number.isFinite(id) });
  const [editOpen, setEditOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [setStatus, { isLoading: statusSaving }] = useSetCustomerStatusMutation();

  const requested = search.get("tab") as Tab | null;
  const tabs: { value: Tab; label: string; count?: number }[] = [
    { value: "overview", label: "Overview" },
    ...(canMeasure ? [{ value: "measurements" as Tab, label: "Measurements", count: customer?.measurementProfileCount }] : []),
    ...(canViewOrders ? [{ value: "orders" as Tab, label: "Orders", count: customer?.orderCount }] : []),
    ...(canViewOrders
      ? [
          { value: "design" as Tab, label: "Design preferences" },
          { value: "payments" as Tab, label: "Payments" },
        ]
      : []),
    { value: "attachments", label: "Attachments" },
    { value: "activity", label: "Activity" },
  ];
  const tab: Tab = tabs.some((x) => x.value === requested) ? (requested as Tab) : "overview";
  const selectTab = (next: Tab) => router.replace(next === "overview" ? pathname : `${pathname}?tab=${next}`, { scroll: false });

  const crumbs = [{ label: "Customers", href: "/customers" }, { label: customer?.fullName ?? "…" }];

  if (!canView) {
    return (
      <>
        <PageHeader title="Customers" />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }
  if (isLoading) return <LoadingState />;
  if (error || !customer) {
    return (
      <>
        <PageHeader title="Customers" crumbs={crumbs} />
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      </>
    );
  }

  const changeStatus = async () => {
    try {
      await setStatus({ id: customer.id, active: !customer.active, reason: reason.trim() || undefined, rowVersion: customer.rowVersion }).unwrap();
      toast.success(customer.active ? "Customer deactivated." : "Customer reactivated.");
      setStatusOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
      if (isConflict(err)) {
        setStatusOpen(false);
        refetch();
      }
    }
  };

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {customer.fullName}
            <Badge tone={customer.active ? "success" : "neutral"}>{customer.active ? "Active" : "Inactive"}</Badge>
          </span>
        }
        description={
          <span className="flex flex-wrap gap-x-3">
            <span className="font-mono">{customer.customerCode}</span>
            <span>{formatMobile(customer.mobile)}</span>
            <span>{`Customer since ${formatDate(customer.createdAt)}`}</span>
          </span>
        }
        actions={
          (canManage || (canCreateOrders && customer.active)) && (
            <>
              {canCreateOrders && customer.active && (
                <LinkButton icon="plus" href={`/orders/new?customerId=${customer.id}`}>
                  New order
                </LinkButton>
              )}
              {canManage && customer.active && (
                <Button variant="secondary" icon="edit" onClick={() => setEditOpen(true)}>
                  Edit
                </Button>
              )}
              {canManage && (
                <Button
                  variant={customer.active ? "ghost" : "primary"}
                  onClick={() => {
                    setReason("");
                    setStatusOpen(true);
                  }}
                >
                  {customer.active ? "Deactivate" : "Reactivate"}
                </Button>
              )}
            </>
          )
        }
      />

      {!customer.active && (
        <div className="mb-5">
          <Alert tone="warning">
            {`This customer was deactivated on ${formatDateTime(customer.deactivatedAt)}. Reactivate to make changes.`}
            {customer.deactivationReason && <span className="block">{`Reason: ${customer.deactivationReason}`}</span>}
          </Alert>
        </div>
      )}

      <Tabs tabs={tabs} value={tab} onChange={selectTab} label="Customer sections" />

      <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && (
          <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <Card title="Customer details">
              <div className="p-5">
                <DescriptionList
                  items={[
                    { label: "Mobile", value: formatMobile(customer.mobile) },
                    { label: "Alternate mobile", value: customer.alternateMobile ? formatMobile(customer.alternateMobile) : "—" },
                    { label: "Email", value: customer.email ?? "—" },
                    { label: "Preferred contact", value: CHANNEL_LABELS[customer.preferredContactChannel ?? "PHONE"] },
                    {
                      label: "Preferred language",
                      value: customer.preferredLanguage ? CUSTOMER_LANGUAGE_LABELS[customer.preferredLanguage] : "—",
                    },
                    { label: "Source", value: SOURCE_LABELS[customer.source] },
                    {
                      label: "Marketing consent",
                      value: customer.marketingConsent
                        ? `Yes (since ${formatDate(customer.consentUpdatedAt)})`
                        : "No",
                    },
                    { label: "Last updated", value: formatDateTime(customer.updatedAt) },
                  ]}
                />
                {customer.notes && (
                  <div className="mt-5 rounded-lg bg-champagne-50 p-4">
                    <p className="text-xs font-medium uppercase tracking-wide text-charcoal-400">Notes</p>
                    <p className="mt-1 whitespace-pre-line text-sm text-charcoal-700">{customer.notes}</p>
                  </div>
                )}
              </div>
            </Card>
            <AddressesCard customer={customer} canManage={canManage} />
          </div>
        )}
        {tab === "measurements" && canMeasure && <ProfilesPanel customer={customer} canManage={canManageMeasurements} />}
        {tab === "orders" && canViewOrders && <CustomerOrders customerId={customer.id} canCreate={canCreateOrders && customer.active} />}
        {tab === "design" && canViewOrders && <DesignPreferencesPanel customerId={customer.id} />}
        {tab === "payments" && canViewOrders && <PaymentsPanel customerId={customer.id} />}
        {tab === "attachments" && <FilesPanel scope={{ customerId: customer.id }} canManage={canManage && customer.active} title="Attachments" />}
        {tab === "activity" && <ActivityTimeline customerId={customer.id} />}
      </div>

      {editOpen && <EditCustomerDialog customer={customer} open={editOpen} onClose={() => setEditOpen(false)} />}

      <ConfirmDialog
        open={statusOpen}
        title={customer.active ? "Deactivate customer?" : "Reactivate customer?"}
        message={customer.active ? "The customer will be hidden from active lists and cannot be edited until reactivated. Their history and measurements are kept." : "The customer will appear in active lists again and can be edited."}
        confirmLabel={customer.active ? "Deactivate" : "Reactivate"}
        danger={customer.active}
        loading={statusSaving}
        onConfirm={changeStatus}
        onClose={() => setStatusOpen(false)}
      >
        {customer.active && (
          <TextAreaField label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} hint="Shown on the customer record and in the activity history." />
        )}
      </ConfirmDialog>
    </>
  );
}

export default function CustomerPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CustomerView />
    </Suspense>
  );
}
