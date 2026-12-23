import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/studio/wordmark";
import { QrSheet } from "@/components/studio/qr-sheet";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { defaultDesign, publicPath } from "@/lib/sleet/model";

export const Route = createFileRoute("/")({ component: Home });

const ROWS = [
  {
    title: "Dynamic destinations",
    body: "The symbol encodes a short link. Change the URL, the UTM tags, or the device split after the cartons are already in the warehouse.",
  },
  {
    title: "Static when it must be",
    body: "Wi-Fi, contacts, and plain text can be baked into the ink. They work with no network. They also cannot expire — Sleet will tell you that before you print.",
  },
  {
    title: "Offline yield",
    body: "Touchpoints are the physical placements: a window, a flap, a badge. Log each drop. Yield is unique scans divided by what you actually put into the world.",
  },
  {
    title: "Scoped keys",
    body: "A partner can read symbols, write them, or see scan detail. Summary analytics never include individual scans. Scan rows never store the raw IP. Device, language, and country stay for the retention window. A keyed hash stays so a return visit is not counted as a new person.",
  },
  {
    title: "Rules that survive the print run",
    body: "Expiry, a scan cap, a start time, and a password all live on the short link. Ghost scans after expiry stay in the ledger so you can see leftover prints.",
  },
  {
    title: "One symbol for the pack",
    body: "A GS1-shaped link carries the GTIN, and optionally a lot and a serial. The same print can open the product page, the instructions, or a passport, and a scan in France can land somewhere else than one in Germany. The country is stored as a two-letter code.",
  },
];

function Home() {
  const [pageUrl, setPageUrl] = useState("https://sleet.studio");
  useEffect(() => setPageUrl(publicPath("/")), []);
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between gap-3 px-5 py-4 md:px-10">
        <Wordmark />
        <nav className="flex items-center gap-1">
          <Link to="/make" className="hidden h-11 items-center px-3 text-sm text-ink-soft sm:inline-flex">
            Make a symbol
          </Link>
          <AuthNav />
        </nav>
      </header>
      <section className="mx-auto grid max-w-6xl items-end gap-10 px-5 pb-8 pt-6 md:grid-cols-12 md:px-10 md:pt-14">
        <div className="md:col-span-7">
          <p className="font-mono text-xs tracking-widest text-signal">API-FIRST QR STUDIO</p>
          <h1 className="mt-4 font-display text-4xl leading-tight text-ink sm:text-5xl md:text-7xl">Print it once. Change it forever.</h1>
          <p className="mt-6 max-w-xl text-lg text-ink-soft">
            Sleet is the ledger for codes that live on paper, packaging, and places. Dynamic links, scan analytics, expiry, and offline yield — with an API your stack can call directly.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <StudioCta />
            <Link to="/make" className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium">
              Make a symbol
            </Link>
            <a href="#api" className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium">
              Read the API
            </a>
          </div>
        </div>
        <div className="md:col-span-5">
          <QrSheet value={pageUrl} design={{ ...defaultDesign(), label: "THIS PAGE" }} filename="sleet-home" />
          <p className="mt-3 text-center font-mono text-xs text-muted">A real symbol of this page.</p>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-10">
        <dl className="border-y border-line">
          {ROWS.map((row) => (
            <div key={row.title} className="grid gap-2 border-b border-line py-5 last:border-b-0 md:grid-cols-12">
              <dt className="font-medium md:col-span-4">{row.title}</dt>
              <dd className="text-ink-soft md:col-span-8">{row.body}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section id="api" className="mx-auto max-w-6xl px-5 py-8 md:px-10">
        <h2 className="font-display text-4xl">The same objects, over HTTP</h2>
        <p className="mt-3 max-w-2xl text-ink-soft">
          Keys look like <span className="font-mono text-sm">slt_live_…</span>. Scopes are explicit. A write key can mint symbols; a summary key cannot read individual scans.
        </p>
        <pre className="mt-6 overflow-x-auto rounded-md bg-ink p-5 font-mono text-sm text-paper">{`curl $ORIGIN/api/v1/codes \\
  -H "Authorization: Bearer slt_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Spring carton","kind":"link","tracked":true,"payload":{"url":"https://brand.example/spring"}}'`}</pre>
      </section>
    </div>
  );
}

function AuthNav() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <div className="h-11 w-28 animate-pulse rounded-md bg-paper-2" />;
  if (user) {
    return (
      <Link to="/app" className="inline-flex h-11 items-center text-sm text-ink-soft">
        {user.displayName || "Studio"}
      </Link>
    );
  }
  return (
    <Link to="/login" className="inline-flex h-11 items-center rounded-md px-3 text-sm">
      Sign in
    </Link>
  );
}

function StudioCta() {
  const { user, isPending } = useCurrentUserState();
  if (isPending) return <div className="h-11 w-36 animate-pulse rounded-md bg-paper-2" />;
  return (
    <Link to={user ? "/app" : "/login"} className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
      {user ? "Open studio" : "Start a studio"}
    </Link>
  );
}
