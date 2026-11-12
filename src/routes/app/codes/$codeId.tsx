import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { useEffect, useState } from "react";
import { ScanChart } from "@/components/studio/chart";
import { Composer } from "@/components/studio/composer";
import { QrSheet } from "@/components/studio/qr-sheet";
import { WhereItLands } from "@/components/studio/where-it-lands";
import { Button, Pill, statusTone } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { changeStatus, fetchCode, fetchScans, fetchSettings, removeCode } from "@/lib/sleet/fns";
import { KIND_LABEL, nativeContent, publicPath, symbolPath } from "@/lib/sleet/model";
import { GS1_LINK_TYPES } from "@/lib/sleet/gs1";

export const Route = createFileRoute("/app/codes/$codeId")({ component: CodePage });

function CodePage() {
  const { codeId } = Route.useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["code", codeId], queryFn: () => fetchCode({ data: codeId }) });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const [short, setShort] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [older, setOlder] = useState<{ id: string; scannedAt: string; device: string; os: string; browser: string; outcome: string; isUnique: boolean }[]>([]);
  const [scanCursor, setScanCursor] = useState<string | null>(null);
  const [loadingScans, setLoadingScans] = useState(false);

  useEffect(() => {
    const row = query.data?.code;
    if (!row) return;
    const path = symbolPath(row);
    const verified = settings.data?.domainStatus === "verified" && settings.data.domainHost ? `https://${settings.data.domainHost}` : "";
    setShort(verified ? `${verified}${path}` : publicPath(path));
  }, [query.data?.code, settings.data?.domainHost, settings.data?.domainStatus]);
  useEffect(() => {
    setOlder([]);
    setScanCursor(query.data?.stats.scansCursor ?? null);
  }, [codeId, query.data?.stats.scansCursor]);

  if (query.isLoading) return <p className="text-sm text-muted">Loading symbol…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  if (!query.data) {
    return (
      <div>
        <h1 className="font-display text-4xl">Symbol not found</h1>
        <Link to="/app/codes" search={{ q: "" }} className="mt-4 inline-flex text-sm text-signal">Back to codes</Link>
      </div>
    );
  }
  const { code, stats } = query.data;
  const scans = [...stats.scans, ...older];
  const utm = { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign };
  const value = code.tracked ? short || "sleet" : nativeContent(code.kind, code.payload, utm);
  const uniqueRate = code.scanCount > 0 ? `${Math.round((code.uniqueCount / code.scanCount) * 100)}%` : "—";
  const utmLabel = [code.utmSource, code.utmMedium, code.utmCampaign].filter(Boolean).join(" / ") || "None";

  async function setStatus(status: "active" | "paused" | "archived") {
    await changeStatus({ data: { id: code.id, status } });
    await queryClient.invalidateQueries({ queryKey: ["code", code.id] });
    await queryClient.invalidateQueries({ queryKey: ["codes"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  }

  async function destroy() {
    await removeCode({ data: code.id });
    window.location.assign("/app/codes");
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/app/codes" search={{ q: "" }} className="text-sm text-muted">All codes</Link>
          <h1 className="mt-2 font-display text-4xl">{code.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Pill tone={statusTone(code.effective)}>{code.effective.replaceAll("_", " ")}</Pill>
            <Pill>{KIND_LABEL[code.kind]}</Pill>
            <Pill tone={code.tracked ? "signal" : "neutral"}>{code.tracked ? "Tracked" : "Static"}</Pill>
            {code.hasPassword ? <Pill tone="copper">Password</Pill> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {code.status === "paused" || code.status === "expired" || code.status === "archived" ? (
            <Button tone="ink" onClick={() => void setStatus("active")}>Resume</Button>
          ) : (
            <Button tone="ghost" onClick={() => void setStatus("paused")}>Pause</Button>
          )}
          {code.status !== "archived" ? <Button tone="ghost" onClick={() => void setStatus("archived")}>Archive</Button> : null}
          {confirm ? (
            <Button tone="danger" onClick={() => void destroy()}>Delete forever</Button>
          ) : (
            <Button tone="quiet" onClick={() => setConfirm(true)}>Delete</Button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <div>
          <QrSheet value={value} design={code.design} filename={code.slug} />
          {code.tracked ? (
            <div className="mt-3 flex items-center gap-2 border border-line bg-surface">
              <p className="min-w-0 flex-1 truncate px-3 font-mono text-xs">{copied ? "Copied" : short || "…"}</p>
              <Button
                tone="ink"
                className="rounded-none"
                disabled={!short}
                onClick={() => {
                  void navigator.clipboard.writeText(short);
                  setCopied(true);
                }}
              >
                Copy link
              </Button>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted">Static payload. Reprint if the content changes.</p>
          )}
        </div>
        <div className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Scans" value={String(code.scanCount)} />
            <Metric label="Unique" value={String(code.uniqueCount)} />
            <Metric label="Unique rate" value={uniqueRate} />
            <Metric label="Cap" value={code.scanLimit == null ? "None" : String(code.scanLimit)} />
          </dl>
          <section className="border border-line bg-surface p-4 md:p-5">
            <h2 className="font-medium">Rules in force</h2>
            <dl className="mt-3 divide-y divide-line text-sm">
              <Rule label="Destination" value={code.destination || "None"} />
              {code.kind === "gs1" ? <Rule label="GTIN" value={code.gtin || "Missing"} /> : null}
              {code.gs1Lot ? <Rule label="Lot" value={code.gs1Lot} /> : null}
              {code.gs1Serial ? <Rule label="Serial" value={code.gs1Serial} /> : null}
              {code.routes.map((rule, index) => (
                <Rule key={`${rule.linkType}-${rule.region}-${rule.lang}-${index}`} label={routeLabel(rule)} value={rule.url} />
              ))}
              {code.iosUrl ? <Rule label="iOS" value={code.iosUrl} /> : null}
              {code.androidUrl ? <Rule label="Android" value={code.androidUrl} /> : null}
              {code.desktopUrl ? <Rule label="Desktop" value={code.desktopUrl} /> : null}
              <Rule label="UTM" value={utmLabel} />
              <Rule label="Opens" value={code.activeFrom ? new Date(code.activeFrom).toLocaleString() : "Immediately"} />
              <Rule label="Expires" value={code.expiresAt ? new Date(code.expiresAt).toLocaleString() : "Never"} />
              <Rule label="Gate" value={code.hasPassword ? "Password required" : "Open"} />
              <Rule
                label="Placement"
                value={code.touchpointName ?? "Unassigned"}
                href={code.touchpointId ? { to: "/app/touchpoints/$touchpointId", id: code.touchpointId } : null}
              />
              <Rule label="Tags" value={code.tags || "None"} />
            </dl>
          </section>
        </div>
      </div>

      <section className="border border-line bg-surface p-4 md:p-6">
        <div className="mb-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-medium">Fourteen days</h2>
            <p className="text-xs text-muted">Filled is every open. The line is a first visit from that device.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {stats.closed.length === 0 ? <span className="text-xs text-muted">No closed visits yet.</span> : null}
            {stats.closed.map((row) => (
              <span key={row.kind} className="rounded-full bg-signal-soft px-3 py-1 text-sm tabular-nums text-signal">{closedLabel(row.kind)} {row.count}</span>
            ))}
            {stats.outcomes.map((row) => (
              <span key={row.outcome} className="rounded-full bg-paper-2 px-3 py-1 text-sm tabular-nums">{row.outcome} {row.count}</span>
            ))}
          </div>
        </div>
        <ScanChart data={stats.series} />
      </section>

      {code.kind === "link" || code.kind === "smart" || code.kind === "gs1" ? (
        <WhereItLands code={code} origin={originOf(short)} />
      ) : null}

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Scans</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-3 py-3 font-medium">Device</th>
                <th className="px-3 py-3 font-medium">Outcome</th>
                <th className="px-4 py-3 font-medium">Visit</th>
              </tr>
            </thead>
            <tbody>
              {scans.length === 0 ? (
                <tr><td className="px-4 py-4 text-muted" colSpan={4}>No scans yet. Open the short link to record one.</td></tr>
              ) : null}
              {scans.map((scan) => (
                <tr key={scan.id} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-xs text-muted">{ago(scan.scannedAt)}</td>
                  <td className="px-3 py-3">{scan.device} · {scan.os} · {scan.browser}</td>
                  <td className="px-3 py-3">{scan.outcome}</td>
                  <td className="px-4 py-3 text-muted">{scan.isUnique ? "First" : "Repeat"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {scanCursor ? (
          <div className="border-t border-line p-3">
            <Button
              tone="ghost"
              disabled={loadingScans}
              onClick={() => {
                setLoadingScans(true);
                void fetchScans({ data: { id: code.id, cursor: scanCursor } })
                  .then((page) => {
                    setOlder((rows) => [...rows, ...page.scans]);
                    setScanCursor(page.nextCursor);
                  })
                  .finally(() => setLoadingScans(false));
              }}
            >
              {loadingScans ? "Loading…" : "Older scans"}
            </Button>
          </div>
        ) : null}
      </section>

      <section className="border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <h2 className="font-medium">Edit</h2>
            <p className="text-sm text-muted">A tracked destination can change without a new symbol. A static one cannot.</p>
          </div>
          <Button tone="ghost" onClick={() => setEditing((open) => !open)}>{editing ? "Close editor" : "Edit symbol"}</Button>
        </div>
        {editing ? <div className="border-t border-line p-4 md:p-6"><Composer initial={code} /></div> : null}
      </section>
    </div>
  );
}

function closedLabel(kind: string) {
  if (kind === "add_to_cart") return "Carts";
  if (kind === "signup") return "Signups";
  if (kind === "review") return "Reviews";
  return kind;
}

function originOf(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return "";
  }
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl tabular-nums">{value}</p>
    </div>
  );
}

function routeLabel(rule: { linkType: string; lang: string; region: string }): string {
  const typed = GS1_LINK_TYPES.find((item) => item.id === rule.linkType)?.label;
  const where = [rule.lang, rule.region].filter(Boolean).join("-");
  if (typed) return where ? `${typed} · ${where}` : typed;
  return where ? `Market · ${where}` : "Default market";
}

function Rule({
  label,
  value,
  href,
}: {
  label: string;
  value: string;
  href?: { to: "/app/touchpoints/$touchpointId"; id: string } | null;
}) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-all">
        {href ? (
          <Link to={href.to} params={{ touchpointId: href.id }} className="text-signal">{value}</Link>
        ) : value}
      </dd>
    </div>
  );
}

function ago(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return formatDistanceToNow(d, { addSuffix: true });
}
