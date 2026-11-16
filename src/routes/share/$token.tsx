import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Wordmark } from "@/components/studio/wordmark";
import { RuleSplit } from "@/components/studio/report";
import { readPublicReport } from "@/lib/sleet/fns";

export const Route = createFileRoute("/share/$token")({ component: SharePage });

function SharePage() {
  const { token } = Route.useParams();
  const query = useQuery({ queryKey: ["public-report", token], queryFn: () => readPublicReport({ data: token }) });
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="px-5 py-4 md:px-10">
        <Link to="/" className="inline-flex"><Wordmark /></Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-16 md:px-10">
        {query.isLoading ? <p className="text-sm text-muted">Loading report…</p> : null}
        {query.error ? <p className="text-sm text-danger">This report is not available.</p> : null}
        {query.data === null && !query.isLoading ? <Missing /> : null}
        {query.data ? <Report data={query.data} /> : null}
      </main>
    </div>
  );
}

function Missing() {
  return (
    <div>
      <h1 className="font-display text-4xl">This report is not available</h1>
      <p className="mt-3 text-ink-soft">The link was revoked, or it never existed.</p>
    </div>
  );
}

function Report({
  data,
}: {
  data: {
    subject: "code" | "touchpoint";
    name: string;
    scans: number;
    unique: number;
    yield: number | null;
    rules: { key: string; label: string; scans: number; unique: number; share: number }[];
  };
}) {
  const yieldLabel = data.yield == null ? "—" : `${Math.round(data.yield * 1000) / 10}%`;
  const yieldHint = data.subject === "touchpoint"
    ? "Unique scans divided by pieces put out."
    : "This symbol's unique scans, divided by pieces on its placement.";
  return (
    <div className="space-y-8">
      <div>
        <p className="font-mono text-xs tracking-widest text-signal">SHARED REPORT</p>
        <h1 className="mt-2 font-display text-4xl">{data.name}</h1>
        <p className="mt-2 text-sm text-muted">The whole print run. Destinations and individual scans are not on this page.</p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-3">
        <Stat label="Scans" value={String(data.scans)} />
        <Stat label="Unique" value={String(data.unique)} />
        <Stat label="Yield" value={yieldLabel} hint={data.yield == null ? "Not measured yet." : yieldHint} />
      </dl>
      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Where scans landed</h2>
        </div>
        <RuleSplit rows={data.rules} />
      </section>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl tabular-nums">{value}</dd>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
