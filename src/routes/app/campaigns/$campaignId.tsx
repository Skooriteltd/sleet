import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ScanChart } from "@/components/studio/chart";
import { CountryList, WindowBar, windowLabel } from "@/components/studio/report";
import { Button, Field, Input, Pill, Textarea } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchCampaign, fetchCampaignAnalytics, removeCampaign, saveCampaign } from "@/lib/sleet/fns";
import { reportWindow } from "@/lib/sleet/window";

export const Route = createFileRoute("/app/campaigns/$campaignId")({ component: CampaignPage });

function localValue(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function CampaignPage() {
  const { campaignId } = Route.useParams();
  const queryClient = useQueryClient();
  const [span, setSpan] = useState(() => reportWindow({ preset: "30" }));
  const query = useQuery({ queryKey: ["campaign", campaignId], queryFn: () => fetchCampaign({ data: campaignId }) });
  const analytics = useQuery({
    queryKey: ["campaign-analytics", campaignId, span.from, span.to],
    queryFn: () => fetchCampaignAnalytics({ data: { id: campaignId, preset: span.preset, from: span.from, to: span.to } }),
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (query.isLoading) return <p className="text-sm text-muted">Loading campaign…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  if (!query.data) return <div><h1 className="font-display text-4xl">Not found</h1><Link to="/app/campaigns" className="text-sm text-signal">Back</Link></div>;

  const { campaign, codes } = query.data;

  async function save(partial: Partial<{ name: string; status: "active" | "paused"; startsAt: string | null; expiresAt: string | null; pausedMessage: string; scheduledMessage: string; expiredMessage: string; fenceLat: number | null; fenceLng: number | null; fenceRadiusM: number | null }>) {
    setBusy(true);
    setError("");
    const result = await saveCampaign({
      data: {
        id: campaign.id,
        campaign: {
          name: partial.name ?? campaign.name,
          status: partial.status ?? campaign.status,
          startsAt: partial.startsAt === undefined ? campaign.startsAt : partial.startsAt,
          expiresAt: partial.expiresAt === undefined ? campaign.expiresAt : partial.expiresAt,
          pausedMessage: partial.pausedMessage ?? campaign.pausedMessage,
          scheduledMessage: partial.scheduledMessage ?? campaign.scheduledMessage,
          expiredMessage: partial.expiredMessage ?? campaign.expiredMessage,
          fenceLat: partial.fenceLat === undefined ? campaign.fenceLat : partial.fenceLat,
          fenceLng: partial.fenceLng === undefined ? campaign.fenceLng : partial.fenceLng,
          fenceRadiusM: partial.fenceRadiusM === undefined ? campaign.fenceRadiusM : partial.fenceRadiusM,
        },
      },
    });
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["campaign", campaignId] });
    await queryClient.invalidateQueries({ queryKey: ["campaigns"] });
    await queryClient.invalidateQueries({ queryKey: ["codes"] });
  }

  async function onRemove() {
    setBusy(true);
    setError("");
    const result = await removeCampaign({ data: campaign.id });
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    window.location.assign("/app/campaigns");
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Link to="/app/campaigns" className="text-sm text-muted">Campaigns</Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-4xl">{campaign.name}</h1>
            <Pill tone={campaign.status === "active" ? "signal" : "copper"}>{campaign.status}</Pill>
          </div>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">Pausing this campaign pauses every member that is not already expired or archived. A symbol’s own expiry still applies if it is sooner.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button tone="ink" disabled={busy} onClick={() => void save({ status: campaign.status === "active" ? "paused" : "active" })}>
            {campaign.status === "active" ? "Deactivate" : "Activate"}
          </Button>
          <Button tone="quiet" disabled={busy || campaign.members > 0} onClick={() => void onRemove()}>Remove</Button>
        </div>
      </div>
      {campaign.members > 0 ? <p className="text-xs text-muted">Remove is available once every symbol has left the campaign.</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Members" value={String(campaign.members)} hint="All time" />
        <Metric label="Scans" value={String(campaign.scans)} hint="All time" />
        <Metric label="Unique" value={String(campaign.uniques)} hint="All time" />
        <Metric label="Closed" value={String(campaign.closed)} hint="All time" />
      </dl>

      <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-medium">This window</h2>
            <p className="text-xs text-muted">{windowLabel(span)}. The same report the analytics endpoint returns.</p>
          </div>
          <WindowBar span={span} onChange={setSpan} />
        </div>
        {analytics.data ? (
          <>
            <dl className="grid gap-3 sm:grid-cols-4">
              <Metric label="Scans" value={String(analytics.data.totals.scans)} hint={`${analytics.data.totals.previous} in the previous window`} />
              <Metric label="Unique" value={String(analytics.data.totals.unique)} />
              <Metric label="Closed" value={String(analytics.data.totals.closed)} />
              <Metric label="Members" value={String(analytics.data.members.length)} />
            </dl>
            <ScanChart data={analytics.data.series} />
            <CountryList rows={analytics.data.countries} total={analytics.data.totals.scans} />
          </>
        ) : (
          <p className="text-sm text-muted">{analytics.isLoading ? "Loading the window…" : "No report."}</p>
        )}
      </section>

      <Editor
        name={campaign.name}
        starts={localValue(campaign.startsAt)}
        expires={localValue(campaign.expiresAt)}
        paused={campaign.pausedMessage}
        scheduled={campaign.scheduledMessage}
        message={campaign.expiredMessage}
        lat={campaign.fenceLat}
        lng={campaign.fenceLng}
        radius={campaign.fenceRadiusM}
        busy={busy}
        onSave={(value) => void save(value)}
      />

      <section className="overflow-x-auto border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Symbols</h2>
        </div>
        <table className="w-full min-w-[36rem] text-left text-sm">
          <thead className="text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Symbol</th>
              <th className="px-3 py-3 font-medium">Effective</th>
              <th className="px-3 py-3 font-medium">Scans in window</th>
              <th className="px-4 py-3 font-medium">Unique in window</th>
            </tr>
          </thead>
          <tbody>
            {codes.length === 0 ? <tr><td className="px-4 py-4 text-muted" colSpan={4}>No symbols yet. Assign one from the composer.</td></tr> : null}
            {codes.map((code) => (
              <tr key={code.id} className="border-t border-line">
                <td className="px-4 py-3"><Link to="/app/codes/$codeId" params={{ codeId: code.id }} className="font-medium">{code.name}</Link></td>
                <td className="px-3 py-3">{code.effective}</td>
                <td className="px-3 py-3 tabular-nums">{analytics.data?.members.find((row) => row.id === code.id)?.scans ?? code.scanCount}</td>
                <td className="px-4 py-3 tabular-nums">{analytics.data?.members.find((row) => row.id === code.id)?.unique ?? code.uniqueCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function Editor({
  name,
  starts,
  expires,
  paused,
  scheduled,
  message,
  lat,
  lng,
  radius,
  busy,
  onSave,
}: {
  name: string;
  starts: string;
  expires: string;
  paused: string;
  scheduled: string;
  message: string;
  lat: number | null;
  lng: number | null;
  radius: number | null;
  busy: boolean;
  onSave: (value: { name: string; startsAt: string | null; expiresAt: string | null; pausedMessage: string; scheduledMessage: string; expiredMessage: string; fenceLat: number | null; fenceLng: number | null; fenceRadiusM: number | null }) => void;
}) {
  const [draftName, setName] = useState(name);
  const [draftStarts, setStarts] = useState(starts);
  const [draftExpires, setExpires] = useState(expires);
  const [draftPaused, setPaused] = useState(paused);
  const [draftScheduled, setScheduled] = useState(scheduled);
  const [draftMessage, setMessage] = useState(message);
  const [draftLat, setLat] = useState(lat == null ? "" : String(lat));
  const [draftLng, setLng] = useState(lng == null ? "" : String(lng));
  const [draftRadius, setRadius] = useState(radius == null ? "" : String(radius));
  return (
    <form
      className="grid gap-4 border border-line bg-surface p-4 md:grid-cols-2 md:p-5"
      onSubmit={(event) => {
        event.preventDefault();
        onSave({
          name: draftName,
          startsAt: draftStarts ? new Date(draftStarts).toISOString() : null,
          expiresAt: draftExpires ? new Date(draftExpires).toISOString() : null,
          pausedMessage: draftPaused,
          scheduledMessage: draftScheduled,
          expiredMessage: draftMessage,
          fenceLat: draftLat === "" ? null : Number(draftLat),
          fenceLng: draftLng === "" ? null : Number(draftLng),
          fenceRadiusM: draftRadius === "" ? null : Number(draftRadius),
        });
      }}
    >
      <Field label="Name"><Input value={draftName} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Starts"><Input type="datetime-local" value={draftStarts} onChange={(e) => setStarts(e.target.value)} /></Field>
      <Field label="Expires"><Input type="datetime-local" value={draftExpires} onChange={(e) => setExpires(e.target.value)} /></Field>
      <Field label="Fence latitude" hint="Blank means no campaign fence. A symbol with its own circle keeps that one."><Input inputMode="decimal" value={draftLat} onChange={(e) => setLat(e.target.value)} placeholder="6.4541" /></Field>
      <Field label="Fence longitude"><Input inputMode="decimal" value={draftLng} onChange={(e) => setLng(e.target.value)} placeholder="3.3947" /></Field>
      <Field label="Radius in metres" hint="50 to 500,000. Members without their own fence use this circle."><Input inputMode="numeric" value={draftRadius} onChange={(e) => setRadius(e.target.value)} placeholder="150" /></Field>
      <Field label="Paused" hint="Shown while the campaign is deactivated. Blank keeps the default."><Textarea value={draftPaused} onChange={(e) => setPaused(e.target.value)} /></Field>
      <Field label="Not live yet" hint="Shown before the start date. Blank keeps the default."><Textarea value={draftScheduled} onChange={(e) => setScheduled(e.target.value)} /></Field>
      <Field label="Expired" hint="Shown after the expiry, unless the symbol has its own message."><Textarea value={draftMessage} onChange={(e) => setMessage(e.target.value)} /></Field>
      <div className="md:col-span-2"><Button tone="ink" disabled={busy}>{busy ? "Saving…" : "Save campaign"}</Button></div>
    </form>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </div>
  );
}
