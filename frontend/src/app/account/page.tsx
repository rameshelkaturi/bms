"use client";

import { useMe } from "@/lib/auth";
import { Card, DescriptionList, PageHeader } from "@/components/ui/Feedback";
import { PasswordChangeForm } from "@/components/PasswordChangeForm";
import { useToast } from "@/components/ui/Toaster";
import { ROLE_LABELS } from "@/lib/labels";

export default function AccountPage() {
  const me = useMe();
  const toast = useToast();
  if (!me) return null;

  return (
    <>
      <PageHeader title="My account" description="Your profile and password." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <div className="p-5">
            <DescriptionList
              items={[
                { label: "Full name", value: me.fullName },
                { label: "Email", value: me.email },
                { label: "Role", value: ROLE_LABELS[me.role] ?? me.role },
              ]}
            />
          </div>
        </Card>
        <Card title="Change password">
          <div className="p-5">
            <p className="mb-4 text-sm text-charcoal-500">Changing your password signs you out on your other devices.</p>
            <PasswordChangeForm onDone={() => toast.success("Your password has been updated.")} />
          </div>
        </Card>
      </div>
    </>
  );
}
