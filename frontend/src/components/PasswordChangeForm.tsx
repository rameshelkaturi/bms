"use client";

import { useState } from "react";
import { useChangePasswordMutation } from "@/lib/api";
import { errorMessage, fieldErrors } from "@/lib/errors";
import { Alert } from "./ui/Feedback";
import { Button } from "./ui/Button";
import { TextField } from "./ui/Field";

export function PasswordChangeForm({ onDone }: { onDone: () => void }) {
  const [change, { isLoading }] = useChangePasswordMutation();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!current) local.currentPassword = "This field is required.";
    if (next.length < 12) local.newPassword = "Use at least 12 characters.";
    if (next !== confirm) local.confirm = "The passwords don't match.";
    setErrors(local);
    setFormError(undefined);
    if (Object.keys(local).length) return;
    try {
      await change({ currentPassword: current, newPassword: next }).unwrap();
      onDone();
    } catch (err) {
      const fe = fieldErrors(err);
      setErrors(fe);
      if (!Object.keys(fe).length) setFormError(errorMessage(err));
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {formError && <Alert tone="danger">{formError}</Alert>}
      <TextField
        label="Current password"
        type="password"
        autoComplete="current-password"
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
        error={errors.currentPassword}
        required
      />
      <TextField
        label="New password"
        type="password"
        autoComplete="new-password"
        value={next}
        onChange={(e) => setNext(e.target.value)}
        error={errors.newPassword}
        hint="At least 12 characters, including letters and numbers. Don't include your email name."
        required
      />
      <TextField
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
        required
      />
      <Button type="submit" loading={isLoading} className="w-full">
        Update password
      </Button>
    </form>
  );
}
