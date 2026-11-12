import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Pill, Select, statusTone } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchTouchpoints, saveTouchpoint } from "@/lib/sleet/fns";
import { MEDIUMS } from "@/lib/sleet/model";

export const Route = createFileRoute("/app/touchpoints/")({ component: TouchpointsPage });

function TouchpointsPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["touchpoints"], queryFn: () => fetchTouchpoints() });
  const [name, setName] = useState("");
  const [medium, setMedium] = useState("poster");
  const [venue, setVenue] = useState("");
  const [city, setCity] = useState("");
  const [printQty, setPrintQty] = useState("0");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);

  if (query.isLoading) return <p className="text-sm text-muted">Loading touchpoints…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  const rows = query.data ?? [];

  async function onCreate() {
    setBusy(true);
    setError("");
    const result = await saveTouchpoint({
      data: {
        touch: {
          name,
          medium,
          venue,
          city,
          status: "draft",
          printQty: Number(printQty) || 0,
          notes: "",
          startsOn: "",
          endsOn: "",
        },
      },
    });
    setBusy(false);
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setName("");
    setVenue("");
    setCity("");
    setCreating(false);
    await queryClient.invalidateQueries({ queryKey: ["touchpoints"] });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">OFFLINE</p>
          <h1 className="mt-2 font-display text-4xl">Touchpoints</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">A placement is where the print lives. Yield is unique scans divided by the pieces you actually put out.</p>
        </div>
        <Button tone={creating ? "ghost" : "ink"} onClick={() => setCreating((open) => !open)}>{creating ? "Close" : "New placement"}</Button>
      </div>
      {creating ? (
      <form
        className="grid gap-4 border border-line bg-surface p-4 md:grid-cols-2 md:p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void onCreate();
        }}
      >
        <Field label="Name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="North cafe windows" /></Field>
        <Field label="Medium">
          <Select value={medium} onChange={(e) => setMedium(e.target.value)}>
            {MEDIUMS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </Select>
        </Field>
        <Field label="Venue"><Input value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="Harbor Market" /></Field>
        <Field label="City"><Input value={city} onChange={(e) => setCity(e.target.value)} /></Field>
        <Field label="Print quantity" hint="What you ordered, not what is already in the world.">
          <Input inputMode="numeric" value={printQty} onChange={(e) => setPrintQty(e.target.value)} />
        </Field>
        <div className="flex items-end">
          <Button type="submit" disabled={busy}>Add touchpoint</Button>
        </div>
        {error ? <p className="text-sm text-danger md:col-span-2">{error}</p> : null}
      </form>
      ) : null}
      <ul className="divide-y divide-line border-y border-line">
        {rows.length === 0 ? <li className="py-6 text-sm text-muted">No placements yet. A poster with no touchpoint is just a file.</li> : null}
        {rows.map((row) => {
          const yieldPct = row.distributedQty > 0 ? Math.round((row.uniqueCount / row.distributedQty) * 1000) / 10 : null;
          return (
            <li key={row.id} className="grid gap-2 py-4 md:grid-cols-12 md:items-center">
              <div className="md:col-span-5">
                <Link to="/app/touchpoints/$touchpointId" params={{ touchpointId: row.id }} className="font-medium">
                  {row.name}
                </Link>
                <p className="text-sm text-muted">{row.mediumLabel}{row.city ? ` · ${row.city}` : ""}{row.venue ? ` · ${row.venue}` : ""}</p>
              </div>
              <div className="md:col-span-2"><Pill tone={statusTone(row.status)}>{row.status.replace("_", " ")}</Pill></div>
              <p className="text-sm tabular-nums md:col-span-3">{row.distributedQty} distributed · {row.uniqueCount} unique</p>
              <p className="font-display text-2xl tabular-nums md:col-span-2 md:text-right">{yieldPct == null ? "—" : `${yieldPct}%`}</p>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
