"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { bmsApi, useLoginMutation, usePasswordResetAvailabilityQuery } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import { useAppDispatch } from "@/lib/store";
import { AuthLayout } from "@/components/AuthLayout";
import { Alert } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { PasswordField, TextField } from "@/components/ui/Field";

/** Only same-origin relative paths are accepted to prevent open redirects. */
function safeNext(value: string | null): string {
  // Browsers strip tabs/newlines while parsing, so "/\t/evil.example" would otherwise become "//evil.example".
  if (!value || !value.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(value)) return "/";
  try {
    const url = new URL(value, window.location.origin);
    if (url.origin !== window.location.origin) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const dispatch = useAppDispatch();
  const [login, { isLoading }] = useLoginMutation();
  const { data: reset } = usePasswordResetAvailabilityQuery();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Enter your email and password.");
      return;
    }
    setError(undefined);
    try {
      const me = await login({ email: email.trim(), password }).unwrap();
      dispatch(bmsApi.util.resetApiState());
      dispatch(bmsApi.util.upsertQueryData("me", undefined, me));
      router.replace(me.mustChangePassword ? "/change-password" : safeNext(params.get("next")));
    } catch (err) {
      setError(errorMessage(err));
      setPassword("");
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error && <Alert tone="danger">{error}</Alert>}
      <TextField
        label="Email"
        type="email"
        autoComplete="username"
        inputMode="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        autoFocus
      />
      <PasswordField
        label="Password"
        autoComplete="current-password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      <Button type="submit" loading={isLoading} className="w-full">
        Sign in
      </Button>
      {reset?.enabled ? (
        <p className="text-center text-sm">
          <Link href="/forgot-password" className="text-wine-700 hover:underline">
            Forgot your password?
          </Link>
        </p>
      ) : (
        <p className="text-center text-xs text-charcoal-400">Forgot your password? Ask the boutique owner to reset it.</p>
      )}
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthLayout title="Welcome back" subtitle="Sign in with your staff account to continue.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthLayout>
  );
}
