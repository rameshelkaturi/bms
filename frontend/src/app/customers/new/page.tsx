"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCreateCustomerMutation } from "@/lib/api";
import { useCan } from "@/lib/auth";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { Alert, Card, EmptyState, PageHeader } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toaster";
import { CustomerFormFields, formFromCustomer, toCustomerInput, validateCustomer } from "@/components/customers/CustomerForm";

export default function NewCustomerPage() {
  const router = useRouter();
  const toast = useToast();
  const canManage = useCan("CUSTOMER_MANAGE");
  const [form, setForm] = useState(formFromCustomer);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [create, { isLoading }] = useCreateCustomerMutation();

  const crumbs = [{ label: "Customers", href: "/customers" }, { label: "New customer" }];

  if (!canManage) {
    return (
      <>
        <PageHeader title="New customer" crumbs={crumbs} />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const local = validateCustomer(form);
    setErrors(local);
    setFormError(undefined);
    if (Object.keys(local).length) {
      setFormError("Please correct the highlighted fields.");
      return;
    }
    try {
      const created = await create(toCustomerInput(form)).unwrap();
      toast.success(`Customer ${created.customerCode} created.`);
      router.push(`/customers/${created.id}`);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? "Please correct the highlighted fields." : errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader title="New customer" description="Register a customer to record measurements and orders." crumbs={crumbs} />
      <form onSubmit={submit} noValidate className="max-w-3xl">
        <Card>
          <div className="space-y-5 p-5">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <CustomerFormFields value={form} onChange={setForm} errors={errors} allowAddress />
          </div>
          <div className="flex justify-end gap-2 border-t border-champagne-100 bg-champagne-50/60 px-5 py-3">
            <LinkButton href="/customers" variant="secondary">
              Cancel
            </LinkButton>
            <Button type="submit" loading={isLoading}>
              Save customer
            </Button>
          </div>
        </Card>
      </form>
    </>
  );
}
