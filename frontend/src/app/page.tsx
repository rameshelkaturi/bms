"use client";

import Link from "next/link";
import { useDashboardQuery } from "@/lib/api";
import { can, useMe } from "@/lib/auth";
import { formatDate, formatDateTime, formatMobile, formatMoney, formatNumber } from "@/lib/format";
import { Card, EmptyState, ErrorState, LoadingState, PageHeader } from "@/components/ui/Feedback";
import { LinkButton } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { OrderStatusBadge } from "@/components/orders/StatusBadges";

function Kpi({ icon, label, value, href }: { icon: IconName; label: string; value: string; href?: string }) {
  const body = (
    <div className="flex items-center gap-4 rounded-xl border border-champagne-200 bg-white p-5 shadow-card transition-colors hover:border-champagne-300">
      <span className="rounded-lg bg-wine-50 p-3 text-wine-700">
        <Icon name={icon} size={22} />
      </span>
      <div>
        <p className="text-sm text-charcoal-500">{label}</p>
        <p className="mt-0.5 font-display text-3xl text-charcoal-900">{value}</p>
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl">
      {body}
    </Link>
  ) : (
    body
  );
}

export default function DashboardPage() {
  const me = useMe();
  const allowed = can(me, "DASHBOARD_VIEW");
  const { data, error, isLoading, refetch } = useDashboardQuery(undefined, { skip: !allowed });
  const firstName = me?.fullName.split(" ")[0] ?? "";

  if (!allowed) {
    return (
      <>
        <PageHeader title={`Namaste, ${firstName}`} />
        <Card>
          <EmptyState icon="shield" title="You don't have access to this area" message="Ask the boutique owner if you need this permission." />
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Namaste, ${firstName}`}
        description="Here's what is happening at the boutique."
        actions={
          <>
            {can(me, "ORDER_MANAGE") && <LinkButton href="/orders/new" icon="plus">New order</LinkButton>}
            {can(me, "CUSTOMER_MANAGE") && (
              <LinkButton href="/customers/new" icon="plus" variant={can(me, "ORDER_MANAGE") ? "secondary" : "primary"}>
                New customer
              </LinkButton>
            )}
          </>
        }
      />
      {isLoading ? (
        <LoadingState />
      ) : error || !data ? (
        <Card>
          <ErrorState error={error} onRetry={refetch} />
        </Card>
      ) : (
        <div className="space-y-6">
          {data.orders && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Kpi icon="orders" label="Open orders" value={formatNumber(data.orders.activeOrders)} href="/orders?status=OPEN" />
              <Kpi icon="history" label="Due in the next 7 days" value={formatNumber(data.orders.dueNext7Days)} href="/orders?status=OPEN&sort=promisedDate" />
              <Kpi icon="alert" label="Overdue orders" value={formatNumber(data.orders.overdueOrders)} href="/orders?overdue=true" />
              <Kpi icon="rupee" label="Balance to collect" value={formatMoney(data.orders.balanceDue)} />
            </div>
          )}
          {data.orders && (data.orders.garmentsReady > 0 || data.orders.overdueGarments > 0 || data.orders.draftOrders > 0) && (
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-charcoal-600">
              {data.orders.garmentsReady > 0 && <span>{`${data.orders.garmentsReady} garment(s) ready for delivery`}</span>}
              {data.orders.overdueGarments > 0 && <span className="text-danger-700">{`${data.orders.overdueGarments} garment(s) past their due date`}</span>}
              {data.orders.draftOrders > 0 && (
                <Link href="/orders?status=DRAFT" className="text-wine-700 hover:underline">{`${data.orders.draftOrders} draft order(s) to complete`}</Link>
              )}
            </p>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {data.activeCustomers != null && (
              <Kpi icon="customers" label="Active customers" value={formatNumber(data.activeCustomers)} href="/customers" />
            )}
            {data.newCustomersLast30Days != null && (
              <Kpi icon="plus" label="New customers (30 days)" value={formatNumber(data.newCustomersLast30Days)} />
            )}
            {data.measurementVersionsLast30Days != null && (
              <Kpi icon="ruler" label="Measurements recorded (30 days)" value={formatNumber(data.measurementVersionsLast30Days)} />
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {data.recentOrders && (
              <Card title="Recent orders" actions={<Link href="/orders" className="text-sm font-medium text-wine-700 hover:underline">View all</Link>}>
                {data.recentOrders.length === 0 ? (
                  <EmptyState icon="orders" title="No orders yet" />
                ) : (
                  <ul className="divide-y divide-champagne-100">
                    {data.recentOrders.map((o) => (
                      <li key={o.id}>
                        <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-champagne-50">
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-charcoal-800">{`${o.orderNumber} · ${o.customerName}`}</span>
                            <span className="block text-xs text-charcoal-400">{`Delivery ${formatDate(o.promisedDate)}`}</span>
                          </span>
                          <OrderStatusBadge status={o.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            {data.recentCustomers && (
              <Card title="Recently added customers" actions={<Link href="/customers" className="text-sm font-medium text-wine-700 hover:underline">View all</Link>}>
                {data.recentCustomers.length === 0 ? (
                  <EmptyState icon="customers" title="No customers yet" />
                ) : (
                  <ul className="divide-y divide-champagne-100">
                    {data.recentCustomers.map((c) => (
                      <li key={c.id}>
                        <Link href={`/customers/${c.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-champagne-50">
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-charcoal-800">{c.fullName}</span>
                            <span className="block text-xs text-charcoal-400">
                              {c.customerCode} · {formatMobile(c.mobile)}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-charcoal-400">{formatDateTime(c.createdAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
            {data.recentMeasurements && (
              <Card title="Recent measurements">
                {data.recentMeasurements.length === 0 ? (
                  <EmptyState icon="ruler" title="No measurements recorded yet" />
                ) : (
                  <ul className="divide-y divide-champagne-100">
                    {data.recentMeasurements.map((m) => (
                      <li key={`${m.profileId}-${m.versionNo}`}>
                        <Link href={`/measurements/${m.profileId}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-champagne-50">
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-charcoal-800">
                              {m.customerName} — {m.garmentTypeName}
                            </span>
                            <span className="block text-xs text-charcoal-400">
                              {m.profileLabel} · {`V${m.versionNo}`} · {m.capturedByName}
                            </span>
                          </span>
                          <span className="shrink-0 text-xs text-charcoal-400">{formatDateTime(m.createdAt)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
