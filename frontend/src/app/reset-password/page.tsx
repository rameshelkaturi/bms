"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { bmsApi, useConfirmPasswordResetMutation } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { useAppDispatch } from "@/lib/store";
import { AuthLayout } from "@/components/AuthLayout";
import { Alert } from "@/components/ui/Feedback";
import { Button, LinkButton } from "@/components/ui/Button";
import { PasswordField } from "@/components/ui/Field";

function subscribeHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function ResetPasswordPage() {
  // The token travels in the URL fragment so it never reaches server or proxy logs.
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash, () => "");
  const token = new URLSearchParams(hash.slice(1)).get("token");
  const dispatch = useAppDispatch();
  const [confirmReset, { isLoading }] = useConfirmPasswordResetMutation();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();
  const [done, setDone] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    const local: Record<string, string> = {};
    if (password.length < 12) local.newPassword = "Use at least 12 characters.";
    if (password !== repeat) local.repeat = "The passwords don't match.";
    setErrors(local);
    setFormError(undefined);
    if (Object.keys(local).length) return;
    try {
      await confirmReset({ token, newPassword: password }).unwrap();
      dispatch(bmsApi.util.resetApiState());
      setDone(true);
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      setFormError(Object.keys(fe).length ? undefined : errorMessage(err));
    }
  };

  return (
    <AuthLayout title="Choose a new password" subtitle="Use at least 12 characters, with letters and numbers.">
      <div className="space-y-4">
        {done ? (
          <>
            <Alert tone="success">Your password has been changed. Sign in with the new one.</Alert>
            <LinkButton href="/login" className="w-full">
              Sign in
            </LinkButton>
          </>
        ) : !token ? (
          <Alert tone="warning">This page needs the link from your reset email. Request a new one below.</Alert>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4">
            {formError && <Alert tone="danger">{formError}</Alert>}
            <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.newPassword} required autoFocus />
            <PasswordField label="Confirm new password" autoComplete="new-password" value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat} required />
            <Button type="submit" loading={isLoading} className="w-full">
              Change password
            </Button>
          </form>
        )}
        {!done && (
          <p className="text-center text-sm">
            <Link href="/forgot-password" className="text-wine-700 hover:underline">
              Request a new link
            </Link>
          </p>
        )}
      </div>
    </AuthLayout>
  );
}
