"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { bmsApi, useLogoutMutation, useMeQuery } from "@/lib/api";
import { useAppDispatch } from "@/lib/store";
import { AuthLayout } from "@/components/AuthLayout";
import { PasswordChangeForm } from "@/components/PasswordChangeForm";
import { LoadingState } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toaster";

export default function ChangePasswordPage() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const toast = useToast();
  const { data: me, error, isLoading } = useMeQuery();
  const [logout] = useLogoutMutation();
  const unauthenticated = !!error && "status" in error && error.status === 401;

  useEffect(() => {
    if (unauthenticated) router.replace("/login");
  }, [unauthenticated, router]);

  const signOut = async () => {
    await logout().unwrap().catch(() => undefined);
    dispatch(bmsApi.util.resetApiState());
    router.replace("/login");
  };

  return (
    <AuthLayout
      title="Change password"
      subtitle={me?.mustChangePassword ? "For your security, set a new password before continuing." : "Choose a new password for your account."}
    >
      {isLoading || !me ? (
        <LoadingState />
      ) : (
        <>
          <PasswordChangeForm
            onDone={() => {
              toast.success("Your password has been updated.");
              router.replace("/");
            }}
          />
          <Button variant="ghost" className="mt-3 w-full" onClick={signOut}>
            Sign out
          </Button>
        </>
      )}
    </AuthLayout>
  );
}
