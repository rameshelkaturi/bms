"use client";

import type { ReactNode } from "react";
import { Icon } from "./ui/Icon";

/** Branded split layout for the sign-in and forced password change screens. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <div className="relative hidden overflow-hidden bg-panel p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="absolute -right-24 -top-24 h-96 w-96 rounded-full border-[40px] border-champagne-200/10"
        />
        <div aria-hidden="true" className="absolute -bottom-32 left-10 h-80 w-80 rounded-full bg-rosegold/15 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-champagne-200 text-wine-800">
            <Icon name="scissors" size={22} />
          </span>
          <span className="font-display text-2xl">Threads &amp; Knots</span>
        </div>
        <div className="relative max-w-md">
          <p className="font-display text-4xl leading-tight">Every stitch, every measurement, beautifully kept.</p>
        </div>
        <p className="relative text-xs uppercase tracking-[0.2em] text-champagne-100/90">Boutique Management System</p>
      </div>
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-panel text-champagne-100">
              <Icon name="scissors" size={20} />
            </span>
            <span className="font-display text-xl text-wine-900">Threads &amp; Knots</span>
          </div>
          <h1 className="text-3xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-charcoal-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
