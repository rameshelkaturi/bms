"use client";

import Link from "next/link";
import { useState } from "react";
import { useMarkAllNotificationsReadMutation, useMarkNotificationsReadMutation, useNotificationsQuery } from "@/lib/api";
import { errorMessage } from "@/lib/errors";
import type { AppNotification } from "@/lib/types";
import { Badge, Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toaster";

const SEVERITY: Record<AppNotification["severity"], { label: string; tone: "danger" | "warning" | "neutral" }> = {
  DANGER: { label: "Urgent", tone: "danger" },
  WARNING: { label: "Attention", tone: "warning" },
  INFO: { label: "Info", tone: "neutral" },
};

export default function NotificationsPage() {
  const toast = useToast();
  const [view, setView] = useState<"ALL" | "UNREAD">("ALL");
  const { data, error, isLoading, refetch } = useNotificationsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [markRead] = useMarkNotificationsReadMutation();
  const [markAll, { isLoading: markingAll }] = useMarkAllNotificationsReadMutation();

  const run = (action: Promise<unknown>) => action.catch((err: unknown) => toast.error(errorMessage(err)));
  const items = data?.items.filter((n) => view === "ALL" || !n.read) ?? [];

  return (
    <>
      <PageHeader
        title="Notifications"
        description="Due dates, delayed work, trials, ready garments, payments and stock that need attention. They clear once resolved."
        actions={
          (data?.unreadCount ?? 0) > 0 && (
            <Button variant="secondary" icon="check" loading={markingAll} onClick={() => run(markAll().unwrap())}>
              Mark all as read
            </Button>
          )
        }
      />
      <div className="mb-4">
        <SegmentedControl label="Show" value={view} onChange={setView} options={[{ value: "ALL", label: "All" }, { value: "UNREAD", label: `Unread (${data?.unreadCount ?? 0})` }]} />
      </div>
      <Card>
        {isLoading ? (
          <LoadingState />
        ) : error || !data ? (
          <ErrorState error={error} onRetry={refetch} />
        ) : items.length === 0 ? (
          <EmptyState icon="bell" title={view === "UNREAD" ? "No unread notifications" : "Nothing needs your attention"} />
        ) : (
          <ul className="divide-y divide-champagne-100">
            {items.map((n) => (
              <li key={n.key} className={`flex flex-wrap items-start justify-between gap-3 px-5 py-3 text-sm ${n.read ? "" : "bg-champagne-50/60"}`}>
                <div className="min-w-0 wrap-anywhere">
                  <p className="flex flex-wrap items-center gap-2">
                    <Badge tone={SEVERITY[n.severity].tone}>{SEVERITY[n.severity].label}</Badge>
                    <Link href={n.href} onClick={() => !n.read && run(markRead([n.key]).unwrap())} className={`text-wine-800 hover:underline ${n.read ? "" : "font-semibold"}`}>
                      {n.title}
                    </Link>
                    {!n.read && <span className="sr-only">Unread</span>}
                  </p>
                  <p className="mt-1 text-charcoal-600">{n.message}</p>
                </div>
                {!n.read && (
                  <Button size="sm" variant="ghost" onClick={() => run(markRead([n.key]).unwrap())} aria-label={`Mark "${n.title}: ${n.message}" as read`}>
                    Mark as read
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
