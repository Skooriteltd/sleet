import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button, Field, Input, Pill, Textarea } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { claimHost, clearHost, dropKey, fetchKeys, fetchSettings, issueKey, updateSettings, verifyHost } from "@/lib/sleet/fns";
import { challengeName, openLine, txtLine } from "@/lib/sleet/domain";
import { API_CATALOG, SCOPES, closeSnippet, publicPath, type Scope } from "@/lib/sleet/model";

export const Route = createFileRoute("/app/developers")({ component: DevelopersPage });

function DevelopersPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const keys = useQuery({ queryKey: ["keys"], queryFn: () => fetchKeys() });
  const [name, setName] = useState("");
  const [workspace, setWorkspace] = useState<string | null>(null);
  const [host, setHost] = useState<string | null>(null);
  const [scopes, setScopes] = useState<Scope[]>(["codes:read", "codes:write", "analytics:read"]);
  const [keyName, setKeyName] = useState("Production");
  const [fresh, setFresh] = useState("");
  const [tryKey, setTryKey] = useState("");
  const [path, setPath] = useState("/api/v1/codes");
  const [body, setBody] = useState('{\n  "name": "From the console",\n  "kind": "link",\n  "tracked": true,\n  "payload": { "url": "https://example.com/hello" }\n}');
  const [method, setMethod] = useState("GET");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const [liveOrigin, setLiveOrigin] = useState("");
  useEffect(() => {
    setLiveOrigin(publicPath("/").replace(/\/$/, ""));
  }, []);

  const err = settings.error ?? keys.error;
  if (err) {
    const message = err instanceof Error ? err.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
  }

  const workspaceValue = workspace ?? settings.data?.workspaceName ?? "";
  const hostValue = host ?? settings.data?.domainHost ?? "";
  const domainStatus = settings.data?.domainStatus ?? "none";
  const closeOrigin = domainStatus === "verified" && settings.data?.domainHost ? `https://${settings.data.domainHost}` : liveOrigin;

  async function saveWorkspace() {
    const result = await updateSettings({ data: { workspaceName: workspaceValue, publicBase: settings.data?.publicBase ?? "" } });
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
  }

  async function onClaim() {
    const result = await claimHost({ data: hostValue });
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
  }

  async function onVerify() {
    const result = await verifyHost();
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
  }

  async function onClear() {
    await clearHost();
    setHost("");
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["settings"] });
  }

  async function mint() {
    const result = await issueKey({ data: { name: keyName, scopes } });
    if ("error" in result && result.error) {
      setError(result.error);
      return;
    }
    if (!("token" in result) || !result.token) return;
    setFresh(result.token);
    setTryKey(result.token);
    setError("");
    await queryClient.invalidateQueries({ queryKey: ["keys"] });
  }

  async function send() {
    const headers: Record<string, string> = { authorization: `Bearer ${tryKey.trim()}` };
    let payload: string | undefined;
    if (method !== "GET") {
      headers["content-type"] = "application/json";
      payload = body;
    }
    const res = await fetch(path.startsWith("/") ? path : `/${path}`, { method, headers, body: payload });
    const text = await res.text();
    setResponse(`${res.status}\n${text}`);
  }

  return (
    <div className="space-y-10">
      <div>
        <p className="font-mono text-xs tracking-widest text-signal">DEVELOPERS</p>
        <h1 className="mt-2 font-display text-4xl">Keys and the print host</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">Tracked symbols are minted on a hostname you have proven. A typed origin is not proof, so it is not what goes to print.</p>
      </div>
      <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-medium">Print host</h2>
          <Pill tone={domainStatus === "verified" ? "signal" : domainStatus === "pending" ? "copper" : "neutral"}>{domainStatus}</Pill>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Workspace name">
            <Input value={workspaceValue} onChange={(e) => setWorkspace(e.target.value)} />
          </Field>
          <Field label="Hostname" hint="The host phones will show before the page opens. Example: go.brand.com">
            <Input value={hostValue} onChange={(e) => setHost(e.target.value)} placeholder="go.brand.com" disabled={domainStatus === "verified"} />
          </Field>
        </div>
        {domainStatus !== "none" && settings.data?.domainHost ? (
          <div className="border border-line bg-paper-2 p-4 text-sm">
            {domainStatus === "pending" && settings.data.domainToken ? (
              <>
                <p>Publish this TXT record, then check it. DNS can take a few minutes.</p>
                <p className="mt-3 font-mono text-xs">Name<br />{challengeName(settings.data.domainHost)}</p>
                <p className="mt-2 break-all font-mono text-xs">Value<br />{settings.data.domainToken}</p>
              </>
            ) : null}
            <p className={domainStatus === "pending" ? "mt-4" : ""}>
              Point a CNAME at this deployment. The check reads the TXT record, then requests the hostname. A matching record alone stays pending.
            </p>
            <p className="mt-3 font-mono text-xs">CNAME<br />{settings.data.domainHost}</p>
            <p className="mt-2 font-mono text-xs">Target<br />cname.vercel-dns.com</p>
            {settings.data.appHost ? (
              <p className="mt-3 text-ink-soft">This deployment answers at <span className="font-mono">{settings.data.appHost}</span>.</p>
            ) : null}
            <dl className="mt-4 space-y-2 border-t border-line pt-3">
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted">TXT record</dt>
                <dd>{txtLine(settings.data.domainTxt)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2">
                <dt className="text-muted">Opens this studio</dt>
                <dd>{openLine(settings.data.domainOpen)}</dd>
              </div>
            </dl>
          </div>
        ) : null}
        {domainStatus === "verified" ? (
          <p className="text-sm text-ink-soft">Symbols encode <span className="font-mono">https://{settings.data?.domainHost}/r/…</span> and GS1 packs encode <span className="font-mono">/01/…</span> on the same host.</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button tone="ghost" onClick={() => void saveWorkspace()}>Save name</Button>
          {domainStatus === "verified" ? (
            <Button tone="quiet" onClick={() => void onClear()}>Remove host</Button>
          ) : (
            <Button tone="ink" onClick={() => void onClaim()}>{domainStatus === "pending" ? "Update host" : "Claim host"}</Button>
          )}
          {domainStatus === "pending" || domainStatus === "verified" ? <Button tone="ink" onClick={() => void onVerify()}>Check host</Button> : null}
        </div>
      </section>
      <section className="space-y-4">
        <h2 className="font-display text-2xl">API keys</h2>
        <div className="grid gap-3">
          {SCOPES.map((scope) => (
            <label key={scope.id} className="flex items-start gap-3 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={scopes.includes(scope.id)}
                onChange={(e) => {
                  setScopes((current) => e.target.checked ? [...current, scope.id] : current.filter((id) => id !== scope.id));
                }}
              />
              <span>
                <span className="font-medium">{scope.label}</span>
                <span className="mt-0.5 block text-muted">{scope.detail}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Input className="max-w-xs" value={keyName} onChange={(e) => setKeyName(e.target.value)} />
          <Button tone="ink" onClick={() => void mint()}>Issue key</Button>
        </div>
        {fresh ? (
          <div className="border border-signal bg-signal-soft p-4">
            <p className="text-sm font-medium text-signal">Copy this key now. It is stored only as a hash.</p>
            <p className="mt-2 break-all font-mono text-sm">{fresh}</p>
          </div>
        ) : null}
        <ul className="divide-y divide-line border-y border-line">
          {(keys.data ?? []).map((key) => (
            <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
              <div>
                <p className="font-medium">{key.name}</p>
                <p className="font-mono text-xs text-muted">{key.prefix}… · {key.scopes.join(", ") || "none"}</p>
              </div>
              {key.revokedAt ? (
                <span className="text-danger">Revoked</span>
              ) : (
                <Button tone="ghost" onClick={() => void dropKey({ data: key.id }).then(() => queryClient.invalidateQueries({ queryKey: ["keys"] }))}>
                  Revoke
                </Button>
              )}
            </li>
          ))}
          {(keys.data ?? []).length === 0 ? <li className="py-4 text-sm text-muted">No keys yet.</li> : null}
        </ul>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Close a scan</h2>
        <p className="max-w-2xl text-sm text-ink-soft">
          A redirect adds <span className="font-mono">sleet_scan</span>. The destination page posts that token once, as a review, a signup, or an add to cart. No key is required. The IP address is not part of the call.
        </p>
        {closeOrigin ? (
          <pre className="overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{closeSnippet(closeOrigin, "add_to_cart")}</pre>
        ) : (
          <p className="text-sm text-muted">The snippet uses this site until a host is verified.</p>
        )}
      </section>
      <section>
        <h2 className="font-display text-2xl">Reference</h2>
        <div className="mt-3 overflow-x-auto border border-line">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-paper-2 text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Method</th>
                <th className="px-3 py-3 font-medium">Path</th>
                <th className="px-3 py-3 font-medium">Scope</th>
                <th className="px-3 py-3 font-medium">What it does</th>
              </tr>
            </thead>
            <tbody>
              {API_CATALOG.map((row) => (
                <tr key={row.method + row.path} className="border-t border-line">
                  <td className="px-3 py-3 font-mono text-xs">{row.method}</td>
                  <td className="px-3 py-3 font-mono text-xs">{row.path}</td>
                  <td className="px-3 py-3">{row.scope}</td>
                  <td className="px-3 py-3 text-ink-soft">{row.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">Try a request</h2>
        <p className="text-sm text-muted">Runs against this studio with the key you paste. The secret stays in this browser until you leave.</p>
        <Field label="Bearer key">
          <Input type="password" value={tryKey} onChange={(e) => setTryKey(e.target.value)} placeholder="slt_live_…" />
        </Field>
        <div className="flex flex-wrap gap-3">
          <select className="h-11 rounded-md border border-line bg-surface px-3 text-sm" value={method} onChange={(e) => setMethod(e.target.value)}>
            {["GET", "POST", "PATCH", "DELETE"].map((item) => <option key={item}>{item}</option>)}
          </select>
          <Input className="min-w-64 flex-1" value={path} onChange={(e) => setPath(e.target.value)} />
          <Button tone="ink" disabled={!tryKey.trim()} onClick={() => void send()}>Send</Button>
        </div>
        {method !== "GET" ? <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="font-mono" /> : null}
        {response ? <pre className="overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{response}</pre> : null}
      </section>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {settings.isLoading ? <p className="text-sm text-muted">Loading workspace…</p> : null}
    </div>
  );
}
