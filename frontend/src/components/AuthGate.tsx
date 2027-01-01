"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useMeQuery } from "@/lib/api";
import { AppShell } from "@/components/AppShell";
import { ErrorState, LoadingState } from "@/components/ui/Feedback";

/** Routes reachable without a signed-in session; they render without the app shell. */
const PUBLIC_ROUTES = ["/login", "/change-password", "/forgot-password", "/reset-password"];

export function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some((route) => pathname === route || pathname.startsWith(`${route}/`));
}

function FullPage({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center">{children}</div>;
}

/** Client-side auth gate: the API remains the source of truth for authorization on every request. */
function SignedIn({ children }: { children: ReactNode }) {
  const { data: me, error, isLoading, isFetching, refetch } = useMeQuery();
  const router = useRouter();
  const pathname = usePathname();
  const status = error && "status" in error ? error.status : undefined;
  const unauthenticated = status === 401;
  const mustChange = !!me?.mustChangePassword;

  useEffect(() => {
    if (unauthenticated) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [unauthenticated, pathname, router]);

  // Wait for an in-flight refresh: right after a password change the cached flag is still stale.
  useEffect(() => {
    if (mustChange && !isFetching) router.replace("/change-password");
  }, [mustChange, isFetching, router]);

  if (isLoading || unauthenticated || mustChange) {
    return (
      <FullPage>
        <LoadingState label="Checking your session…" />
      </FullPage>
    );
  }
  if (error || !me) {
    return (
      <FullPage>
        <ErrorState error={error} onRetry={refetch} />
      </FullPage>
    );
  }
  return <AppShell me={me}>{children}</AppShell>;
}

/** Wraps every page: public routes render as they are; all others require a session and use the app shell. */
export function AuthGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return isPublicRoute(pathname) ? <>{children}</> : <SignedIn>{children}</SignedIn>;
}
