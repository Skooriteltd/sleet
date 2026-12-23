import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { useState } from "react";
import { Button, Field, Input, Pill } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchWebhooks, pingWebhook, removeWebhook, saveWebhook } from "@/lib/sleet/fns";

export const Route = createFileRoute("/app/webhooks")({ component: WebhooksPage });

const EVENTS = [
  { id: "scan.recorded", label: "scan.recorded", detail: "Every recorded visit, including expired and paused outcomes." },
  { id: "scan.converted", label: "scan.converted", detail: "Once, when a scan is closed as a review, signup, or add to cart." },
  { id: "code.expired", label: "code.expired", detail: "Once, when a symbol's own cap or date closes it." },
];

function WebhooksPage() {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["webhooks"], queryFn: () => fetchWebhooks() });
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["scan.recorded"]);
  const [error, setError] = useState("");
  const [secret, setSecret] = useState("");
  const [adding, setAdding] = useState(false);

  if (query.isLoading) return <p className="text-sm text-muted">Loading webhooks…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  const data = query.data;
  if (!data) return null;

  const latest = new Map<string, (typeof data.deliveries)[number]>();
  for (const row of data.deliveries) {
    if (!latest.has(row.webhookId)) latest.set(row.webhookId, row);
  }
  const failed = data.deliveries.filter((row) => !row.ok).length;

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["webhooks"] });
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">DELIVERY</p>
          <h1 className="mt-2 font-display text-4xl">Webhooks</h1>
          <p className="mt-2 max-w-2xl text-sm text-ink-soft">
            Each delivery sends <span className="font-mono">x-sleet-timestamp</span> and <span className="font-mono">x-sleet-signature</span> (sha256 of the timestamp, a dot, and the raw body). A failed endpoint is retried for about half an hour. An endpoint that already accepted that event is not sent it again. Public https on port 443 only.
          </p>
        </div>
        <Button tone={adding ? "ghost" : "ink"} onClick={() => setAdding((open) => !open)}>{adding ? "Close" : "Add endpoint"}</Button>
      </div>

      <dl className="grid gap-3 sm:grid-cols-3">
        <Metric label="Endpoints" value={String(data.hooks.length)} />
        <Metric label="Recent deliveries" value={String(data.deliveries.length)} />
        <Metric label="Failures in view" value={String(failed)} />
      </dl>

      {secret ? (
        <div className="border border-signal bg-signal-soft p-4">
          <p className="text-sm font-medium text-signal">Signing secret — copy it now. It will not be shown again.</p>
          <p className="mt-2 break-all font-mono text-sm">{secret}</p>
        </div>
      ) : null}

      {adding ? (
        <form
          className="space-y-4 border border-line bg-surface p-4 md:p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void (async () => {
              const result = await saveWebhook({ data: { url, events } });
              if ("error" in result && result.error) {
                setError(result.error);
                return;
              }
              if (!("webhook" in result) || !result.webhook) return;
              setSecret(result.webhook.secret);
              setUrl("");
              setError("");
              setAdding(false);
              await refresh();
            })();
          }}
        >
          <Field label="Endpoint URL" hint="Public https, port 443. Private hosts and redirects are refused.">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/sleet" />
          </Field>
          <div className="space-y-2">
            {EVENTS.map((item) => (
              <label key={item.id} className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={events.includes(item.id)}
                  onChange={(e) => setEvents((current) => e.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))}
                />
                <span>
                  <span className="font-mono">{item.label}</span>
                  <span className="mt-0.5 block text-muted">{item.detail}</span>
                </span>
              </label>
            ))}
          </div>
          <Button type="submit">Save endpoint</Button>
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </form>
      ) : null}

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Endpoints</h2>
        </div>
        <ul className="divide-y divide-line">
          {data.hooks.length === 0 ? <li className="px-4 py-4 text-sm text-muted">No endpoints. Scans stay in the ledger until you add one.</li> : null}
          {data.hooks.map((hook) => {
            const last = latest.get(hook.id);
            return (
              <li key={hook.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                <div className="min-w-0">
                  <p className="break-all font-medium">{hook.url}</p>
                  <p className="mt-1 font-mono text-xs text-muted">{hook.events.join(", ")} · {hook.secret}</p>
                  <p className="mt-2 text-sm text-ink-soft">
                    {last ? `${last.ok ? "Last delivery ok" : "Last delivery failed"} · ${last.detail} · ${ago(last.createdAt)}` : "No delivery yet"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={last ? (last.ok ? "signal" : "danger") : "neutral"}>{last ? (last.ok ? "Healthy" : "Failing") : "Idle"}</Pill>
                  <Button tone="ghost" onClick={() => void pingWebhook({ data: hook.id }).then(refresh)}>Send test</Button>
                  <Button tone="quiet" onClick={() => void removeWebhook({ data: hook.id }).then(refresh)}>Remove</Button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="border border-line bg-surface">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-medium">Recent deliveries</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">When</th>
                <th className="px-3 py-3 font-medium">Event</th>
                <th className="px-3 py-3 font-medium">Result</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.deliveries.length === 0 ? (
                <tr><td className="px-4 py-4 text-muted" colSpan={4}>Tests and scans show up here.</td></tr>
              ) : null}
              {data.deliveries.map((row) => (
                <tr key={row.id} className="border-t border-line">
                  <td className="px-4 py-3 font-mono text-xs text-muted">{ago(row.createdAt)}</td>
                  <td className="px-3 py-3 font-mono text-xs">{row.event}</td>
                  <td className={row.ok ? "px-3 py-3 text-signal" : "max-w-xs px-3 py-3 break-words text-danger"}>{row.ok ? "Delivered" : row.detail}</td>
                  <td className="px-4 py-3 tabular-nums text-muted">{row.statusCode ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <p className="text-sm text-muted">{label}</p>
      <p className="mt-1 font-display text-3xl tabular-nums">{value}</p>
    </div>
  );
}

function ago(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return formatDistanceToNow(d, { addSuffix: true });
}
