import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Pill, Select, Textarea, statusTone } from "@/components/ui";
import { PrintRun, printPill } from "@/components/studio/print-run";
import { RuleSplit } from "@/components/studio/report";
import { ShareReport } from "@/components/studio/share-report";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchSettings, fetchTouchpoint, logDrop, removeTouchpoint, saveTouchpoint } from "@/lib/sleet/fns";
import { MEDIUMS } from "@/lib/sleet/model";
import { printMark } from "@/lib/sleet/print";

export const Route = createFileRoute("/app/touchpoints/$touchpointId")({ component: TouchpointPage });

function TouchpointPage() {
  const { touchpointId } = Route.useParams();
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["touchpoint", touchpointId], queryFn: () => fetchTouchpoint({ data: touchpointId }) });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const [qty, setQty] = useState("1");
  const [placedOn, setPlacedOn] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);

  if (query.isLoading) return <p className="text-sm text-muted">Loading touchpoint…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  if (!query.data) {
    return <div><h1 className="font-display text-4xl">Not found</h1><Link to="/app/touchpoints" className="text-sm text-signal">Back</Link></div>;
  }
  const { touchpoint, drops, codes, outcomes } = query.data;
  const yieldPct = touchpoint.distributedQty > 0 ? Math.round((touchpoint.uniqueCount / touchpoint.distributedQty) * 1000) / 10 : null;
  const uniques = codes.reduce((sum, code) => sum + code.uniqueCount, 0);
  const stored = settings.data?.domainStatus ?? "none";
  const host = stored === "verified" && settings.data?.domainHost ? `https://${settings.data.domainHost}` : "";
  const domainStatus = host ? "verified" : stored === "pending" ? "pending" : "none";

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["touchpoint", touchpointId] });
    await queryClient.invalidateQueries({ queryKey: ["touchpoints"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link to="/app/touchpoints" className="text-sm text-muted">Touchpoints</Link>
          <h1 className="mt-2 font-display text-4xl">{touchpoint.name}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Pill tone={statusTone(touchpoint.status)}>{touchpoint.status.replaceAll("_", " ")}</Pill>
            <Pill>{touchpoint.mediumLabel}</Pill>
            {touchpoint.city ? <Pill>{touchpoint.city}</Pill> : null}
          </div>
          <p className="mt-2 text-sm text-ink-soft">{touchpoint.venue || "No venue recorded"}</p>
        </div>
        <Button tone="ghost" onClick={() => setEditing((open) => !open)}>{editing ? "Close editor" : "Edit placement"}</Button>
      </div>

      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric label="Yield" value={yieldPct == null ? "—" : `${yieldPct}%`} hint="Unique scans divided by pieces put out" />
        <Metric label="Distributed" value={String(touchpoint.distributedQty)} hint={`${touchpoint.printQty} printed`} />
        <Metric label="Unique scans" value={String(touchpoint.uniqueCount || uniques)} hint={`${codes.length} symbols on this placement`} />
        <Metric label="Per thousand" value={outcomes.perThousand == null ? "—" : String(outcomes.perThousand)} hint={outcomes.closed ? `${outcomes.closed} closed scans` : "Reviews, signups, and carts"} />
      </dl>

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Where scans landed</h2>
          <p className="text-xs text-muted">Every redirect on this placement. The address stays in the studio.</p>
        </div>
        <RuleSplit rows={query.data.rules} />
      </section>

      <ShareReport subject="touchpoint" subjectId={touchpoint.id} />

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Drops</h2>
          <p className="text-sm text-muted">Distribution stays at zero until a drop is logged. Print quantity is what you ordered.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Placed</th>
                <th className="px-3 py-3 font-medium">Quantity</th>
                <th className="px-4 py-3 font-medium">Note</th>
              </tr>
            </thead>
            <tbody>
              {drops.length === 0 ? (
                <tr><td className="px-4 py-4 text-muted" colSpan={3}>No drops yet. Yield cannot be measured.</td></tr>
              ) : null}
              {drops.map((drop) => (
                <tr key={drop.id} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-xs">{drop.placedOn}</td>
                  <td className="px-3 py-3 tabular-nums">{drop.qty}</td>
                  <td className="px-4 py-3 text-ink-soft">{drop.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form
          className="grid gap-3 border-t border-line p-4 md:grid-cols-[8rem_11rem_minmax(0,1fr)_auto] md:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            void (async () => {
              const result = await logDrop({ data: { id: touchpoint.id, qty: Number(qty), placedOn, note } });
              if ("error" in result && result.error) {
                setError(result.error);
                return;
              }
              setError("");
              setNote("");
              await refresh();
            })();
          }}
        >
          <Field label="Quantity"><Input inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          <Field label="Placed on"><Input type="date" value={placedOn} onChange={(e) => setPlacedOn(e.target.value)} /></Field>
          <Field label="Note"><Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="North window, eye level" /></Field>
          <Button type="submit">Log drop</Button>
          {error ? <p className="text-sm text-danger md:col-span-4">{error}</p> : null}
        </form>
      </section>

      <section className="border border-line bg-surface">
        <PrintRun placement={touchpoint.name} domainStatus={domainStatus} host={host} codes={codes} />
        <ul className="divide-y divide-line">
          {codes.length === 0 ? <li className="px-4 py-4 text-sm text-muted">None yet. Assign one from the symbol editor.</li> : null}
          {codes.map((code) => {
            const mark = printMark({ tracked: code.tracked, domainStatus });
            return (
              <li key={code.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <Link to="/app/codes/$codeId" params={{ codeId: code.id }} className="font-medium">{code.name}</Link>
                  {mark.ready ? null : <p className="text-xs text-copper">{mark.reason}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  {printPill(code.tracked, domainStatus)}
                  <span className="font-mono text-sm tabular-nums text-muted">{code.uniqueCount} unique · {code.scanCount} scans</span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {editing ? (
        <EditTouch
          initial={touchpoint}
          confirm={confirm}
          onConfirm={() => setConfirm(true)}
          onDelete={() => {
            void (async () => {
              await removeTouchpoint({ data: touchpoint.id });
              window.location.assign("/app/touchpoints");
            })();
          }}
          onSaved={() => {
            setEditing(false);
            void refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function EditTouch({
  initial,
  confirm,
  onConfirm,
  onDelete,
  onSaved,
}: {
  initial: {
    id: string;
    name: string;
    medium: string;
    venue: string;
    city: string;
    status: string;
    printQty: number;
    notes: string;
    startsOn: string;
    endsOn: string;
  };
  confirm: boolean;
  onConfirm: () => void;
  onDelete: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  return (
    <form
      className="grid gap-4 border border-line bg-surface p-4 md:grid-cols-2 md:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        void (async () => {
          const result = await saveTouchpoint({
            data: {
              id: initial.id,
              touch: {
                name: form.name,
                medium: form.medium,
                venue: form.venue,
                city: form.city,
                status: form.status,
                printQty: form.printQty,
                notes: form.notes,
                startsOn: form.startsOn,
                endsOn: form.endsOn,
              },
            },
          });
          if ("error" in result && result.error) {
            setError(result.error);
            return;
          }
          onSaved();
        })();
      }}
    >
      <h2 className="font-medium md:col-span-2">Placement details</h2>
      <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
      <Field label="Medium">
        <Select value={form.medium} onChange={(e) => setForm({ ...form, medium: e.target.value })}>
          {MEDIUMS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </Select>
      </Field>
      <Field label="Venue"><Input value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} /></Field>
      <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
      <Field label="Status">
        <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
          <option value="draft">Draft</option>
          <option value="in_market">In market</option>
          <option value="retired">Retired</option>
        </Select>
      </Field>
      <Field label="Print quantity"><Input inputMode="numeric" value={String(form.printQty)} onChange={(e) => setForm({ ...form, printQty: Number(e.target.value) || 0 })} /></Field>
      <Field label="Starts"><Input type="date" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} /></Field>
      <Field label="Ends"><Input type="date" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></Field>
      <Field label="Notes"><Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
      <div className="flex flex-wrap items-center gap-2 md:col-span-2">
        <Button type="submit">Save placement</Button>
        {confirm ? (
          <Button tone="danger" onClick={onDelete}>Delete forever</Button>
        ) : (
          <Button tone="quiet" onClick={onConfirm}>Delete</Button>
        )}
      </div>
      {error ? <p className="text-sm text-danger md:col-span-2">{error}</p> : null}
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
