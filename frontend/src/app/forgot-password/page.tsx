"use client";

import Link from "next/link";
import { useState } from "react";
import { useRequestPasswordResetMutation } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { AuthLayout } from "@/components/AuthLayout";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";

export default function ForgotPasswordPage() {
  const [requestReset, { isLoading }] = useRequestPasswordResetMutation();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Enter your email.");
      return;
    }
    setError(undefined);
    try {
      await requestReset({ email: email.trim() }).unwrap();
      setSent(true);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <AuthLayout title="Forgot password" subtitle="We'll email you a link to choose a new one.">
      <div className="space-y-4">
        {sent ? (
          <Alert tone="success">
            If that address belongs to an active staff account, a reset link is on its way. It works for 30 minutes.
          </Alert>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {error && <Alert tone="danger">{error}</Alert>}
            <TextField label="Email" type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
            <Button type="submit" loading={isLoading} className="w-full">
              Send reset link
            </Button>
          </form>
        )}
        <p className="text-center text-sm">
          <Link href="/login" className="text-wine-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
