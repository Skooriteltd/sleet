import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { CountryList, ExportScans, MediumTable, ScanLine, WindowBar, windowLabel } from "@/components/studio/report";
import { ReadingBoard } from "@/components/studio/reading";
import { Button, Field, Input, Select } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchOverview, fetchPublicConfig, fetchSettings, loadSample, saveSummaryMail, saveWorkspaceBrand } from "@/lib/sleet/fns";
import { colorsContrast, defaultDesign, isKind, symbolPath, type Design } from "@/lib/sleet/model";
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
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  if (query.isLoading) return <p className="text-sm text-muted">Loading the ledger…</p>;
  if (query.error) return <Fail error={query.error} />;
  const data = query.data;
  if (!data) return null;

  const empty = data.totalCodes === 0;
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
          <p className="font-mono text-xs tracking-widest text-signal">INTELLIGENCE</p>
          <h1 className="mt-2 font-display text-4xl">{windowLabel(span)}</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">Performance is the count. The trend is when. Location is the place the network sent. Engagement is a visit that was closed, and the device that opened it.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <WindowBar span={span} onChange={setSpan} />
          {empty ? null : <ExportScans span={span} />}
          <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink">
            New symbol
          </Link>
        </div>
      </div>

      {settings.data?.role === "owner" ? (
        <StudioDesk
          daily={settings.data.digestDaily === "on"}
          weekly={settings.data.digest === "weekly"}
          weekday={settings.data.digestWeekday}
          mail={Boolean(config.data?.mail)}
          brand={settings.data.brand}
        />
      ) : null}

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

      <ReadingBoard
        scans={data.scans}
        unique={data.unique}
        closed={data.closed}
        distributed={data.distributed}
        series={data.series}
        hours={data.hours}
        places={data.places}
        unplaced={data.unplaced}
        devices={data.devices}
      />

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Health label="Paused" value={data.pausedCodes} detail="Held until you resume them" />
        <Health label="Password gates" value={data.gatedCodes} detail="Denied scans do not burn the cap" />
        <Health label="Expiring this week" value={data.expiringSoon} detail="Reprint or extend before they go dark" />
        <Health label="Closed, all kinds" value={closed.total} detail={closed.detail} />
      </ul>

      <section className="border border-line bg-surface p-4 md:p-6">
        <h2 className="font-medium">Country</h2>
        <p className="mt-1 mb-3 text-xs text-muted">From the edge header only. A language tag is not a country.</p>
        <CountryList rows={data.countries} total={data.scans} />
      </section>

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
          <h2 className="font-medium">Engagement</h2>
          <p className="text-xs text-muted">Each line is one visit: when, where, and how. A first visit is one device and network, not a named person.</p>
        </div>
        <ul>
          {data.recent.length === 0 ? <li className="px-4 py-4 text-sm text-muted">Scans appear here the moment a short link is opened.</li> : null}
          {data.recent.map((row) => (
            <ScanLine key={row.id} title={row.codeName} scan={row} />
          ))}
        </ul>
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

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function StudioDesk({
  daily,
  weekly,
  weekday,
  mail,
  brand,
}: {
  daily: boolean;
  weekly: boolean;
  weekday: number;
  mail: boolean;
  brand: Design | null;
}) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [ink, setInk] = useState<Design>(() => brand ?? defaultDesign());

  function saveMail(next: { daily: boolean; weekly: boolean; weekday: number }) {
    setBusy(true);
    void saveSummaryMail({ data: next })
      .then(() => queryClient.invalidateQueries({ queryKey: ["settings"] }))
      .finally(() => setBusy(false));
  }

  function saveInk(apply: boolean) {
    if (!colorsContrast(ink.fg, ink.bg) || !colorsContrast(ink.eye, ink.bg)) {
      setNote("Those colors are too close.");
      return;
    }
    setBusy(true);
    setNote("");
    void saveWorkspaceBrand({ data: { design: ink, apply } })
      .then((result) => {
        if (result && "error" in result && result.error) setNote(result.error);
        else setNote(apply && result && "updated" in result ? `Applied to ${result.updated} symbols.` : "Brand saved. New symbols start here.");
        return queryClient.invalidateQueries({ queryKey: ["settings"] });
      })
      .finally(() => setBusy(false));
  }

  return (
    <section className="grid gap-6 border border-line bg-surface p-4 md:grid-cols-2 md:p-6">
      <div className="space-y-3">
        <h2 className="font-medium">Briefs</h2>
        <p className="text-xs text-muted">
          {mail ? "To the owner only. A day is the previous UTC day. A week ends on the day you choose." : "Mail is not configured, so a brief cannot be sent."}
        </p>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={daily} disabled={!mail || busy} onChange={(event) => saveMail({ daily: event.target.checked, weekly, weekday })} />
          Daily brief
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4" checked={weekly} disabled={!mail || busy} onChange={(event) => saveMail({ daily, weekly: event.target.checked, weekday })} />
          Weekly brief
        </label>
        <Field label="Weekly send day">
          <Select value={String(weekday)} disabled={!mail || busy} onChange={(event) => saveMail({ daily, weekly, weekday: Number(event.target.value) })}>
            {DAYS.map((label, index) => <option key={label} value={String(index + 1)}>{label}</option>)}
          </Select>
        </Field>
      </div>
      <div className="space-y-3">
        <h2 className="font-medium">Brand</h2>
        <p className="text-xs text-muted">New symbols start from this. Existing symbols change only when you apply it. Archived symbols stay as they are.</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Modules"><Input type="color" value={ink.fg} onChange={(event) => setInk({ ...ink, fg: event.target.value })} /></Field>
          <Field label="Eyes"><Input type="color" value={ink.eye} onChange={(event) => setInk({ ...ink, eye: event.target.value })} /></Field>
          <Field label="Ground"><Input type="color" value={ink.bg} onChange={(event) => setInk({ ...ink, bg: event.target.value })} /></Field>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button tone="ink" disabled={busy} onClick={() => saveInk(false)}>Save brand</Button>
          <Button tone="ghost" disabled={busy} onClick={() => saveInk(true)}>Apply to symbols</Button>
        </div>
        {note ? <p className="text-sm text-ink-soft">{note}</p> : null}
      </div>
    </section>
  );
}

function Fail({ error }: { error: unknown }) {
  const message = error instanceof Error ? error.message : "Could not load.";
  if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
  return <p className="text-sm text-danger">{message}</p>;
}
