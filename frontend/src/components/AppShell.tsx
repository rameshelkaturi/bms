"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { bmsApi, useLogoutMutation, useNotificationsQuery } from "@/lib/api";
import { can } from "@/lib/auth";
import { initials } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/lib/store";
import { setMobileNav, toggleSidebar } from "@/lib/uiSlice";
import type { Me, Permission } from "@/lib/types";
import { Icon, type IconName } from "@/components/ui/Icon";
import { ROLE_LABELS } from "@/lib/labels";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  permission: Permission;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Overview",
    items: [
      { href: "/", label: "Dashboard", icon: "dashboard", permission: "DASHBOARD_VIEW" },
      { href: "/my-work", label: "My work", icon: "clipboard", permission: "PRODUCTION_OWN_WORK" },
    ],
  },
  {
    group: "Customers & sales",
    items: [
      { href: "/customers", label: "Customers", icon: "customers", permission: "CUSTOMER_VIEW" },
      { href: "/orders", label: "Orders", icon: "orders", permission: "ORDER_VIEW" },
    ],
  },
  {
    group: "Design & production",
    items: [
      { href: "/production", label: "Production board", icon: "board", permission: "PRODUCTION_VIEW" },
      { href: "/production/tasks", label: "Production tasks", icon: "scissors", permission: "PRODUCTION_VIEW" },
      { href: "/production/tailors", label: "Tailors & workload", icon: "staff", permission: "PRODUCTION_VIEW" },
      { href: "/production/trials", label: "Trials", icon: "calendar", permission: "PRODUCTION_VIEW" },
      { href: "/settings/garments", label: "Garment templates", icon: "template", permission: "CATALOGUE_MANAGE" },
      { href: "/settings/production", label: "Production stages", icon: "template", permission: "CATALOGUE_MANAGE" },
    ],
  },
  {
    group: "Inventory",
    items: [
      { href: "/inventory", label: "Stock items", icon: "box", permission: "INVENTORY_VIEW" },
      { href: "/inventory/suppliers", label: "Suppliers", icon: "customers", permission: "INVENTORY_VIEW" },
      { href: "/inventory/receipts", label: "Purchases", icon: "clipboard", permission: "INVENTORY_MANAGE" },
    ],
  },
  {
    group: "Administration",
    items: [
      { href: "/admin/staff", label: "Staff", icon: "staff", permission: "STAFF_VIEW" },
      { href: "/admin/roles", label: "Roles & permissions", icon: "shield", permission: "ROLE_MANAGE" },
      { href: "/admin/audit", label: "Audit log", icon: "history", permission: "AUDIT_VIEW" },
    ],
  },
];

function matches(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** The nav entry for the page: the longest matching link, so /production/tasks doesn't also highlight /production. */
function activeHref(pathname: string) {
  return NAV.flatMap((g) => g.items.map((i) => i.href))
    .filter((href) => matches(pathname, href))
    .sort((a, b) => b.length - a.length)[0];
}

function NavLinks({ me, collapsed, onNavigate }: { me: Me; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const current = activeHref(pathname);
  return (
    <nav aria-label="Main navigation" className="flex-1 overflow-y-auto px-3 py-4">
      {NAV.map((group) => {
        const items = group.items.filter((i) => can(me, i.permission));
        if (items.length === 0) return null;
        return (
          <div key={group.group} className="mb-5">
            {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-wine-100/90">{group.group}</p>}
            <ul className="space-y-0.5">
              {items.map((item) => {
                const active = item.href === current;
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                        active ? "bg-white/12 font-medium text-white" : "text-wine-100/85 hover:bg-white/8 hover:text-white"
                      } ${collapsed ? "justify-center" : ""}`}
                    >
                      <Icon name={item.icon} size={19} />
                      <span className={collapsed ? "sr-only" : ""}>{item.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-5 py-5 text-white">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-champagne-200 text-wine-800">
        <Icon name="scissors" size={18} />
      </span>
      {!collapsed && (
        <span className="leading-tight">
          <span className="block font-display text-lg">Threads &amp; Knots</span>
          <span className="block text-[11px] uppercase tracking-[0.18em] text-champagne-100">Boutique</span>
        </span>
      )}
    </Link>
  );
}

function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const term = q.trim();
    router.push(term ? `/customers?q=${encodeURIComponent(term)}` : "/customers");
  };
  return (
    <form role="search" onSubmit={submit} className="relative hidden max-w-md flex-1 md:block">
      <label htmlFor="global-search" className="sr-only">
        Search customers
      </label>
      <Icon name="search" size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-charcoal-400" />
      <input
        id="global-search"
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search customers by name, mobile or code"
        className="h-10 w-full rounded-lg border border-charcoal-200 bg-white pl-10 pr-3 text-sm placeholder:text-charcoal-300 focus:border-wine-400 focus:outline-none focus:ring-2 focus:ring-wine-200"
      />
    </form>
  );
}

/** Refetches on navigation instead of polling, so an idle tab never keeps the session alive. */
function NotificationBell() {
  const pathname = usePathname();
  const { data, refetch } = useNotificationsQuery();
  const lastPath = useRef(pathname);

  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    refetch();
  }, [pathname, refetch]);

  const unread = data?.unreadCount ?? 0;
  return (
    <Link
      href="/notifications"
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className="relative rounded-lg p-2 text-charcoal-600 hover:bg-champagne-100"
    >
      <Icon name="bell" />
      {unread > 0 && (
        <span aria-hidden="true" className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-danger-600 px-1 text-center text-[10px] font-semibold leading-4 text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

function UserMenu({ me }: { me: Me }) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const [logout] = useLogoutMutation();

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    await logout().unwrap().catch(() => undefined);
    dispatch(bmsApi.util.resetApiState());
    router.replace("/login");
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="flex h-10 items-center gap-2 rounded-lg px-1.5 hover:bg-champagne-100"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-wine-700 text-xs font-semibold text-white">{initials(me.fullName)}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-sm font-medium text-charcoal-800">{me.fullName}</span>
          <span className="block text-xs text-charcoal-400">{ROLE_LABELS[me.role] ?? me.role}</span>
        </span>
        <Icon name="chevronDown" size={16} className="hidden text-charcoal-400 lg:block" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-56 overflow-hidden rounded-lg border border-champagne-200 bg-white py-1 shadow-lg">
          <p className="border-b border-champagne-100 px-4 py-2 text-xs text-charcoal-400">{me.email}</p>
          <Link role="menuitem" href="/account" onClick={() => setOpen(false)} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-champagne-50">
            <Icon name="user" size={16} />
            My account
          </Link>
          <button role="menuitem" type="button" onClick={signOut} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm hover:bg-champagne-50">
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const dispatch = useAppDispatch();
  const collapsed = useAppSelector((s) => s.ui.sidebarCollapsed);
  const mobileOpen = useAppSelector((s) => s.ui.mobileNavOpen);
  const pathname = usePathname();

  useEffect(() => {
    dispatch(setMobileNav(false));
  }, [pathname, dispatch]);

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only z-50 rounded-md bg-wine-700 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to main content
      </a>

      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col bg-panel transition-[width] print:hidden lg:flex ${collapsed ? "w-[76px]" : "w-64"}`}
        aria-label="Sidebar"
      >
        <Brand collapsed={collapsed} />
        <NavLinks me={me} collapsed={collapsed} />
        <button
          type="button"
          onClick={() => dispatch(toggleSidebar())}
          className="m-3 flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm text-wine-100/80 hover:bg-white/8 hover:text-white"
          aria-label={collapsed ? "Expand menu" : "Collapse menu"}
        >
          <Icon name="sidebar" size={18} />
          {!collapsed && <span>Collapse menu</span>}
        </button>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Main navigation">
          <div className="absolute inset-0 bg-charcoal-900/50" onClick={() => dispatch(setMobileNav(false))} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-panel shadow-xl">
            <div className="flex items-center justify-between pr-3">
              <Brand collapsed={false} />
              <button type="button" onClick={() => dispatch(setMobileNav(false))} className="rounded-md p-2 text-white hover:bg-white/10" aria-label="Close">
                <Icon name="close" />
              </button>
            </div>
            <NavLinks me={me} collapsed={false} onNavigate={() => dispatch(setMobileNav(false))} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-champagne-200 bg-ivory/95 px-4 backdrop-blur print:hidden sm:px-6">
          <button
            type="button"
            onClick={() => dispatch(setMobileNav(true))}
            className="rounded-md p-2 text-charcoal-600 hover:bg-champagne-100 lg:hidden"
            aria-label="Open menu"
          >
            <Icon name="menu" />
          </button>
          {can(me, "CUSTOMER_VIEW") ? <GlobalSearch /> : <div className="flex-1" />}
          <div className="ml-auto flex items-center gap-2">
            <NotificationBell />
            <UserMenu me={me} />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8 lg:py-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>
    </div>
  );
}
