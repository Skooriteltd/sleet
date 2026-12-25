import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Wordmark } from "@/components/studio/wordmark";
import { QrSheet } from "@/components/studio/qr-sheet";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { defaultDesign, publicPath } from "@/lib/sleet/model";

export const Route = createFileRoute("/")({ component: Home });

const ROWS = [
  {
    title: "The symbol, not the picture",
    body: "A phone reads a QR code. What you manage is the symbol: a name, a destination, a life, and a record. When the ink itself has to carry the content — a Wi-Fi network, a contact, a line of text — Sleet says so before you print, because that file cannot be changed later.",
  },
  {
    title: "One registry",
    body: "Every symbol for a workspace lives in one place. Pause it, schedule it, cap it, expire it, archive it, or put it on a campaign. The print can stay on the pack. The registry decides whether it still opens.",
  },
  {
    title: "The destination can move",
    body: "Change the page, the coupon, the video, or the store link after the cartons are in the warehouse. Split by device or by market. Set the next destination to take over at a time you choose. The ink does not change.",
  },
  {
    title: "A record of the placement",
    body: "A scan keeps the time, the device, and whether that visitor has been seen on this symbol before. A city is stored when the network provides one. Hour, medium, and campaign totals say whether the placement worked. This is not a profile of the person, and the network address is not kept.",
  },
  {
    title: "The operation calls it",
    body: "Scoped keys, idempotent creates, and signed webhooks. A packaging line, a store system, or a campaign tool can mint symbols and read the record without someone pasting codes. The contract is GET /api/v1.",
  },
  {
    title: "The shared layer",
    body: "A pack, a poster, a menu, a badge, and a nameplate are different jobs. They share the symbol, the route, and the record. Industry work sits on that layer. Sleet is not a separate generator for each trade.",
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
          <p className="font-mono text-xs tracking-widest text-signal">SYMBOL MANAGEMENT & INTELLIGENCE</p>
          <h1 className="mt-4 font-display text-4xl leading-tight text-ink sm:text-5xl md:text-6xl">Infrastructure for the symbol that leaves the building.</h1>
          <p className="mt-6 max-w-xl text-lg text-ink-soft">
            Sleet is the registry, the routing, and the record for connected packaging, print, and places. One system for the symbol, instead of a pile of codes that go stale the week after they are printed.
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
        <h2 className="font-display text-4xl">The registry, over HTTP</h2>
        <p className="mt-3 max-w-2xl text-ink-soft">
          The same objects the studio manages. Keys look like <span className="font-mono text-sm">slt_live_…</span>. A write key can mint symbols. A summary key cannot read an individual scan.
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
