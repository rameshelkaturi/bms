"use client";

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <p className="font-display text-6xl text-wine-700">404</p>
      <h1 className="mt-3 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-charcoal-500">{"The page you were looking for doesn't exist or has moved."}</p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-full bg-brand px-5 text-sm font-medium text-white shadow-sm hover:bg-brand-hover">
        Go to dashboard
      </Link>
    </div>
  );
}
