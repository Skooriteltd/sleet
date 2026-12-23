import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { CountryList, ExportScans, HourStrip, MediumTable, PlaceList, WindowBar, windowLabel } from "@/components/studio/report";
import { ScanChart } from "@/components/studio/chart";
import { Button, Pill } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchOverview, fetchPublicConfig, loadSample } from "@/lib/sleet/fns";
import { isKind, symbolPath } from "@/lib/sleet/model";
import { reportWindow } from "@/lib/sleet/window";
import { useState } from "react";

export const Route = createFileRoute("/app/")({ component: OverviewPage });

function OverviewPage() {
  const queryClient = useQueryClient();
  const [span, setSpan] = useState(() => reportWindow({ preset: "30" }));
  const query = useQuery({
    queryKey: ["overview", span.from, span.to],
    queryFn: () => fetchOverview({ data: { preset: span.preset, from: span.from, to: span.to } }),
    placeholderData: keepPreviousData,
  });
  const config = useQuery({ queryKey: ["public-config"], queryFn: () => fetchPublicConfig() });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (query.isLoading) return <p className="text-sm text-muted">Loading the ledger…</p>;
  if (query.error) return <Fail error={query.error} />;
  const data = query.data;
  if (!data) return null;

  const yieldLabel = data.offlineYield == null ? "—" : `${Math.round(data.offlineYield * 1000) / 10}%`;
  const empty = data.totalCodes === 0;
  const deviceMax = Math.max(1, ...data.devices.map((row) => row.count));
  const closed = closedLine(data.closed);

  async function onSample() {
    setBusy(true);
    const result = await loadSample();
    setBusy(false);
    if ("error" in result && result.error) {
      setNote(result.error);
      return;
    }
    setNote("");
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
    await queryClient.invalidateQueries({ queryKey: ["codes"] });
    await queryClient.invalidateQueries({ queryKey: ["touchpoints"] });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">LEDGER</p>
          <h1 className="mt-2 font-display text-4xl">{windowLabel(span)}</h1>
          <p className="mt-2 text-sm text-ink-soft">Yield is unique scans divided by pieces put out, for the whole run. A homepage destination is the weak kind.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <WindowBar span={span} onChange={setSpan} />
          {empty ? null : <ExportScans span={span} />}
          <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink">
            New symbol
          </Link>
        </div>
      </div>

      {empty ? (
        <section className="border border-dashed border-line bg-surface p-6 md:p-8">
          <h2 className="font-display text-3xl">Stand up the studio</h2>
          <p className="mt-2 max-w-xl text-ink-soft">A workspace with no symbols has nothing to resolve, nothing to count, and nothing for a partner key to read.</p>
          <ol className="mt-6 grid gap-3 md:grid-cols-3">
            <Step n="01" title="Print a tracked link" body="The short URL stays on the piece. The destination can change later." to="/app/codes/new" action="Compose" />
            <Step n="02" title="Name the placement" body="A touchpoint is the poster, carton, or badge the symbol lives on." to="/app/touchpoints" action="Add one" />
            <Step n="03" title="Issue a partner key" body="Scopes decide whether they can write symbols or only see totals." to="/app/developers" action="Open keys" />
          </ol>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {config.data?.sample ? (
              <Button tone="ink" disabled={busy} onClick={() => void onSample()}>
                {busy ? "Loading…" : "Load a sample fortnight"}
              </Button>
            ) : null}
            {note ? <p className="text-sm text-danger">{note}</p> : null}
          </div>
        </section>
      ) : null}

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Scans" value={String(data.scans)} hint={compare(data.scans, data.scansPrev, data.window.days)} />
        <Stat label="Unique users" value={String(data.unique)} hint="One device and network. Not a named person." />
        <Stat label="Live symbols" value={String(data.activeCodes)} hint={`${data.totalCodes} in the workspace`} />
        <Stat label="Offline yield" value={yieldLabel} hint={data.distributed ? `${data.distributed} pieces distributed` : "Log a drop to measure"} />
      </dl>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Health label="Closed" value={closed.total} detail={closed.detail} />
        <Health label="Paused" value={data.pausedCodes} detail="Held until you resume them" />
        <Health label="Password gates" value={data.gatedCodes} detail="Denied scans do not burn the cap" />
        <Health label="Expiring this week" value={data.expiringSoon} detail="Reprint or extend before they go dark" />
      </ul>

      <section className="border border-line bg-surface">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <h2 className="font-medium">Placements by yield</h2>
            <p className="text-xs text-muted">Unique scans per piece distributed. Unmeasured placements sit last.</p>
          </div>
          <Link to="/app/touchpoints" className="text-sm text-signal">All placements</Link>
        </div>
        <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <tbody>
            {data.placements.length === 0 ? <tr><td className="px-4 py-4 text-muted">No placements yet. A symbol with no touchpoint cannot have a yield.</td></tr> : null}
            {data.placements.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="min-w-0 px-4 py-3">
                  <Link to="/app/touchpoints/$touchpointId" params={{ touchpointId: row.id }} className="font-medium break-words">{row.name}</Link>
                  <p className="text-xs text-muted">{row.status.replaceAll("_", " ")}</p>
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-muted">{row.distributed} out</td>
                <td className="px-4 py-3 text-right font-display text-2xl tabular-nums">{row.yield == null ? "—" : `${Math.round(row.yield * 1000) / 10}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(16rem,1fr)]">
        <section className="border border-line bg-surface p-4 md:p-6">
          <div className="mb-2 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-medium">Scan volume</h2>
              <p className="text-xs text-muted">Filled is every open, including visits whose rows were deleted. The line is distinct devices still on file.</p>
            </div>
          </div>
          <ScanChart data={data.series} />
          <HourStrip rows={data.hours} />
        </section>
        <section className="border border-line bg-surface p-4 md:p-6">
          <h2 className="font-medium">Devices</h2>
          <ul className="mt-4 space-y-3">
            {data.devices.length === 0 ? <li className="text-sm text-muted">No device mix yet.</li> : null}
            {data.devices.map((row) => (
              <li key={row.device}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className="capitalize">{row.device || "Unknown"}</span>
                  <span className="font-mono tabular-nums text-muted">{row.count}</span>
                </div>
                <div className="h-2 rounded-full bg-paper-2">
                  <div className="h-2 rounded-full bg-signal" style={{ width: `${Math.round((row.count / deviceMax) * 100)}%` }} />
                </div>
              </li>
            ))}
          </ul>
          <h3 className="mt-6 font-medium">Place</h3>
          <p className="mt-1 mb-3 text-xs text-muted">City when the network sends one. No map pin.</p>
          <PlaceList rows={data.places} unplaced={data.unplaced} />
          <h3 className="mt-6 font-medium">Country</h3>
          <p className="mt-1 mb-3 text-xs text-muted">From the edge header only. A language tag is not a country.</p>
          <CountryList rows={data.countries} total={data.scans} />
        </section>
      </div>

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Medium</h2>
          <p className="text-xs text-muted">Scans in this window, summed by placement type. Yield is unique users divided by pieces put out.</p>
        </div>
        <MediumTable rows={data.media} />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="font-medium">Most scanned</h2>
            <Link to="/app/codes" search={{ q: "" }} className="shrink-0 text-sm text-signal">All codes</Link>
          </div>
          <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <tbody>
              {data.top.length === 0 ? <tr><td className="px-4 py-4 text-muted">No symbols yet.</td></tr> : null}
              {data.top.map((row, index) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-xs text-muted">{String(index + 1).padStart(2, "0")}</td>
                  <td className="min-w-0 px-3 py-3">
                    <Link to="/app/codes/$codeId" params={{ codeId: row.id }} className="break-words font-medium">{row.name}</Link>
                    <p className="break-all font-mono text-xs text-muted">{printedPath(row)}</p>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <span className="font-medium">{row.scans}</span>
                    <span className="text-muted"> / {row.unique}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>
        <section className="border border-line bg-surface">
          <div className="border-b border-line px-4 py-3">
            <h2 className="font-medium">Needs a decision</h2>
          </div>
          <ul className="divide-y divide-line">
            {data.attention.length === 0 ? <li className="px-4 py-4 text-sm text-muted">Nothing is expiring or sitting silent in market.</li> : null}
            {data.attention.map((row) => (
              <li key={row.id + row.reason} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3">
                <Link to="/app/codes/$codeId" params={{ codeId: row.id }} className="min-w-0 break-words font-medium">{row.name}</Link>
                <span className="text-sm text-copper sm:max-w-48 sm:shrink-0 sm:text-right">{row.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Latest scans</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-3 py-3 font-medium">Symbol</th>
                <th className="hidden px-3 py-3 font-medium md:table-cell">Device</th>
                <th className="px-3 py-3 font-medium">Outcome</th>
                <th className="hidden px-4 py-3 font-medium sm:table-cell">Visit</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.length === 0 ? (
                <tr><td className="px-4 py-4 text-muted" colSpan={5}>Scans appear here the moment a short link is opened.</td></tr>
              ) : null}
              {data.recent.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-xs text-muted">{ago(row.scannedAt)}</td>
                  <td className="px-3 py-3">
                    <span className="font-medium">{row.codeName}</span>
                    <span className="mt-0.5 block truncate font-mono text-xs text-muted">{printedPath(row)}</span>
                  </td>
                  <td className="hidden px-3 py-3 text-ink-soft md:table-cell">{row.device} · {row.os} · {row.browser}</td>
                  <td className="px-3 py-3"><Pill tone={row.outcome === "redirect" || row.outcome === "view" ? "signal" : "copper"}>{row.outcome}</Pill></td>
                  <td className="hidden px-4 py-3 text-muted sm:table-cell">{row.isUnique ? "First" : "Repeat"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function printedPath(row: { kind: string; slug: string; gtin: string; gs1Lot: string; gs1Serial: string }) {
  if (!isKind(row.kind)) return `/r/${row.slug}`;
  return symbolPath({ ...row, kind: row.kind });
}

function closedLine(rows: { kind: string; count: number }[]) {
  const count = (kind: string) => rows.find((row) => row.kind === kind)?.count ?? 0;
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return {
    total,
    detail: total ? `${count("review")} reviews · ${count("signup")} signups · ${count("add_to_cart")} carts` : "The destination page posts sleet_scan",
  };
}

function compare(current: number, previous: number, days: number) {
  if (previous === 0) return current > 0 ? `No scans in the prior ${days} days` : "Quiet in both periods";
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct}% versus the prior ${days} days`;
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 font-display text-4xl tabular-nums">{value}</dd>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

function Health({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <li className="border border-line bg-surface px-4 py-3">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-muted">{detail}</p>
    </li>
  );
}

function Step({
  n,
  title,
  body,
  to,
  action,
}: {
  n: string;
  title: string;
  body: string;
  to: "/app/codes/new" | "/app/touchpoints" | "/app/developers";
  action: string;
}) {
  return (
    <li className="border border-line bg-paper p-4">
      <p className="font-mono text-xs text-signal">{n}</p>
      <h3 className="mt-2 font-medium">{title}</h3>
      <p className="mt-1 text-sm text-ink-soft">{body}</p>
      <Link to={to} className="mt-3 inline-flex text-sm text-signal">{action}</Link>
    </li>
  );
}

function ago(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatDistanceToNow(d, { addSuffix: true });
}

function Fail({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Could not load.";
  if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
  return <p className="text-sm text-danger">{message}</p>;
}
