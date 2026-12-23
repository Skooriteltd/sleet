import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Braces, Flag, LayoutDashboard, MapPin, Menu, QrCode, ScanLine, Search, Shield, Webhook, X } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { UserButton } from "@/lib/auth/gates";
import { fetchSettings, focusStudio } from "@/lib/sleet/fns";
import { cn } from "@/lib/utils";
import { Wordmark } from "./wordmark";

const GROUPS = [
  {
    label: "Operate",
    items: [
      { to: "/app", label: "Overview", icon: LayoutDashboard, exact: true },
      { to: "/app/codes", label: "Codes", icon: QrCode, exact: false },
      { to: "/make", label: "Maker", icon: ScanLine, exact: true },
      { to: "/scan", label: "Reader", icon: Search, exact: true },
      { to: "/app/campaigns", label: "Campaigns", icon: Flag, exact: false },
      { to: "/app/touchpoints", label: "Touchpoints", icon: MapPin, exact: false },
    ],
  },
  {
    label: "Connect",
    items: [
      { to: "/app/developers", label: "Developers", icon: Braces, exact: false },
      { to: "/app/webhooks", label: "Webhooks", icon: Webhook, exact: false },
    ],
  },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const workspace = settings.data?.workspaceName || "Studio";
  const studios = settings.data?.studios ?? [];

  return (
    <div className="min-h-screen bg-paper text-ink">
      {open ? (
        <button
          type="button"
          aria-label="Close menu"
          className="fixed inset-0 z-20 bg-ink/40 md:hidden"
          onClick={() => setOpen(false)}
        />
      ) : null}
      <div className="md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-ink px-3 py-5 text-paper md:static md:flex",
            open ? "flex" : "hidden md:flex",
          )}
        >
          <div className="flex items-center justify-between px-2">
            <Wordmark tone="paper" />
            <button type="button" className="grid h-11 w-11 place-items-center md:hidden" onClick={() => setOpen(false)} aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="mx-2 mt-5 rounded-md bg-white/10 px-3 py-3">
            <p className="font-mono text-xs tracking-widest text-paper/50">WORKSPACE</p>
            <p className="mt-1 truncate text-sm font-medium">{workspace}</p>
            {studios.length > 1 ? (
              <label className="mt-2 block">
                <span className="sr-only">Studio</span>
                <select
                  className="h-11 w-full rounded-md border border-white/20 bg-ink px-2 text-sm"
                  value={settings.data?.studioId ?? ""}
                  onChange={(event) => {
                    void focusStudio({ data: event.target.value }).then(() => queryClient.invalidateQueries());
                  }}
                >
                  {studios.map((studio) => (
                    <option key={studio.ownerId} value={studio.ownerId}>
                      {studio.role === "owner" ? studio.name : `${studio.name} · ${studio.role}`}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
          <nav className="mt-6 flex flex-col gap-5">
            {GROUPS.map((group) => (
              <div key={group.label}>
                <p className="px-3 font-mono text-xs tracking-widest text-paper/50">{group.label}</p>
                <div className="mt-2 flex flex-col gap-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        activeOptions={{ exact: item.exact }}
                        search={item.to === "/app/codes" ? { q: "" } : undefined}
                        onClick={() => setOpen(false)}
                        className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-paper/70"
                        activeProps={{ className: "bg-white/10 text-paper" }}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
            {settings.data?.admin ? (
              <div>
                <p className="px-3 font-mono text-xs tracking-widest text-paper/50">Platform</p>
                <div className="mt-2">
                  <Link
                    to="/app/platform"
                    onClick={() => setOpen(false)}
                    className="flex h-11 items-center gap-3 rounded-md px-3 text-sm text-paper/70"
                    activeProps={{ className: "bg-white/10 text-paper" }}
                  >
                    <Shield className="h-4 w-4" />
                    Platform
                  </Link>
                </div>
              </div>
            ) : null}
          </nav>
          <p className="mt-auto px-3 pt-8 font-mono text-xs text-paper/50">API v1 · /r and /01</p>
        </aside>
        <div className="min-w-0">
          <header className="flex h-16 items-center gap-3 border-b border-line bg-surface px-4 md:px-8">
            <button type="button" className="grid h-11 w-11 place-items-center md:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <form
              className="relative min-w-0 flex-1"
              onSubmit={(event) => {
                event.preventDefault();
                void navigate({ to: "/app/codes", search: { q: q.trim() } });
                setOpen(false);
              }}
            >
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(event) => setQ(event.target.value)}
                placeholder="Search symbols"
                aria-label="Search symbols"
                className="h-11 w-full rounded-md border border-line bg-paper pr-3 pl-9 text-sm"
              />
            </form>
            <span className="hidden items-center gap-2 font-mono text-xs tracking-widest text-signal sm:inline-flex">
              <span className="h-1.5 w-1.5 rounded-full bg-signal" />
              LIVE
            </span>
            <UserButton />
          </header>
          <main className="px-4 py-6 md:px-8 md:py-8">{children}</main>
        </div>
      </div>
    </div>
  );
}

export function ShellSkeleton() {
  return (
    <div className="min-h-screen bg-paper">
      <div className="md:grid md:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="hidden bg-ink md:block" />
        <div className="px-4 py-8 md:px-8">
          <div className="h-8 w-48 animate-pulse rounded-md bg-paper-2" />
          <div className="mt-6 grid gap-3 sm:grid-cols-4">
            <div className="h-24 animate-pulse rounded-lg bg-paper-2" />
            <div className="h-24 animate-pulse rounded-lg bg-paper-2" />
            <div className="h-24 animate-pulse rounded-lg bg-paper-2" />
            <div className="h-24 animate-pulse rounded-lg bg-paper-2" />
          </div>
          <div className="mt-6 h-64 animate-pulse rounded-lg bg-paper-2" />
        </div>
      </div>
    </div>
  );
}
