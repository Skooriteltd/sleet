import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Pill } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchCampaigns, saveCampaign } from "@/lib/sleet/fns";
import { WindowBar, windowLabel } from "@/components/studio/report";
import { reportWindow } from "@/lib/sleet/window";

export const Route = createFileRoute("/app/campaigns/")({ component: CampaignsPage });

function CampaignsPage() {
  const queryClient = useQueryClient();
  const [span, setSpan] = useState(() => reportWindow({ preset: "30" }));
  const query = useQuery({
    queryKey: ["campaigns", span.from, span.to],
    queryFn: () => fetchCampaigns({ data: { preset: span.preset, from: span.from, to: span.to } }),
  });
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [starts, setStarts] = useState("");
  const [expires, setExpires] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (query.isLoading) return <p className="text-sm text-muted">Loading campaigns…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  const rows = query.data ?? [];

  async function onCreate() {
    setBusy(true);
    setError("");
    const result = await saveCampaign({
      data: {
        campaign: {
          name,
          status: "active",
          startsAt: starts ? new Date(starts).toISOString() : null,
          expiresAt: expires ? new Date(expires).toISOString() : null,
          pausedMessage: "",
          scheduledMessage: "",
          expiredMessage: "",
          fenceLat: null,
          fenceLng: null,
          fenceRadiusM: null,
        },
      },
    });
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setName("");
    setStarts("");
    setExpires("");
    setOpen(false);
    await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">GROUP</p>
          <h1 className="mt-2 font-display text-4xl">Campaigns</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">{windowLabel(span)}. Scan totals stay after visit rows are deleted. Unique users are counted from the rows still on file.</p>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">A campaign is optional. A symbol on one inherits its active state and dates, and the totals below are the sum of its members.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <WindowBar span={span} onChange={setSpan} />
          <Button tone={open ? "ghost" : "ink"} onClick={() => setOpen((value) => !value)}>{open ? "Close" : "New campaign"}</Button>
        </div>
      </div>
      {open ? (
        <form
          className="grid gap-4 border border-line bg-surface p-4 md:grid-cols-3 md:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void onCreate();
          }}
        >
          <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Spring cartons" /></Field>
          <Field label="Starts" hint="Blank means immediately."><Input type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} /></Field>
          <Field label="Expires" hint="Blank means no campaign expiry."><Input type="datetime-local" value={expires} onChange={(e) => setExpires(e.target.value)} /></Field>
          {error ? <p className="text-sm text-danger md:col-span-3">{error}</p> : null}
          <div className="md:col-span-3"><Button tone="ink" disabled={busy}>{busy ? "Saving…" : "Create campaign"}</Button></div>
        </form>
      ) : null}
      <div className="overflow-x-auto border border-line bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Campaign</th>
              <th className="px-3 py-3 font-medium">Members</th>
              <th className="px-3 py-3 font-medium">Scans</th>
              <th className="px-3 py-3 font-medium">Unique</th>
              <th className="px-4 py-3 font-medium">Closed</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? <tr><td className="px-4 py-4 text-muted" colSpan={5}>No campaigns. A symbol does not need one.</td></tr> : null}
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-line">
                <td className="px-4 py-3">
                  <Link to="/app/campaigns/$campaignId" params={{ campaignId: row.id }} className="font-medium">{row.name}</Link>
                  <div className="mt-1"><Pill tone={row.status === "active" ? "signal" : "copper"}>{row.status}</Pill></div>
                </td>
                <td className="px-3 py-3 tabular-nums">{row.members}</td>
                <td className="px-3 py-3 tabular-nums">{row.scans}</td>
                <td className="px-3 py-3 tabular-nums">{row.uniques}</td>
                <td className="px-4 py-3 tabular-nums">{row.closed}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
