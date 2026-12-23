import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input, Pill, Select, Textarea } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { chooseHost, claimHost, clearHost, dropGrant, dropKey, eraseStudio, fetchGrants, fetchKeys, fetchReadiness, fetchSettings, issueKey, publishHost, retireHost, saveGrant, updateSettings, verifyHost } from "@/lib/sleet/fns";
import { studioPress } from "@/lib/sleet/hosts";
import { challengeName, openLine, txtLine } from "@/lib/sleet/domain";
import { API_CATALOG, SCOPES, closeSnippet, type Scope } from "@/lib/sleet/model";

function People() {
  const queryClient = useQueryClient();
  const grants = useQuery({ queryKey: ["grants"], queryFn: () => fetchGrants() });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("viewer");
  const [error, setError] = useState("");
  if (grants.data && grants.data.role !== "owner") return null;
  return (
    <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
      <h2 className="font-medium">People</h2>
      <p className="text-sm text-muted">An editor can create and edit. A viewer can read reports and cannot change anything. Neither can erase the workspace or change the host. While the invite is active, that person sees this workspace instead of their own.</p>
      <ul className="space-y-2">
        {(grants.data?.grants ?? []).map((grant) => (
          <li key={grant.id} className="flex items-center justify-between gap-3 border border-line px-3 py-2">
            <span className="min-w-0 truncate text-sm">{grant.email} · {grant.role}</span>
            <Button tone="quiet" className="h-9" onClick={() => void dropGrant({ data: grant.id }).then(() => queryClient.invalidateQueries({ queryKey: ["grants"] }))}>Remove</Button>
          </li>
        ))}
      </ul>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          setError("");
          void saveGrant({ data: { email, role } }).then(async (result) => {
            if ("error" in result && result.error) {
              setError(result.error);
              return;
            }
            setEmail("");
            await queryClient.invalidateQueries({ queryKey: ["grants"] });
          });
        }}
      >
        <Field label="Email">
          <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="w-64" />
        </Field>
        <Field label="Role">
          <Select value={role} onChange={(event) => setRole(event.target.value)}>
            <option value="viewer">Viewer</option>
            <option value="editor">Editor</option>
          </Select>
        </Field>
        <Button type="submit" tone="ink">Invite</Button>
      </form>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </section>
  );
}

function Readiness() {
  const query = useQuery({ queryKey: ["readiness"], queryFn: () => fetchReadiness() });
  if (!query.data) return null;
  return (
    <section className="border border-line bg-surface">
      <div className="border-b border-line px-4 py-3">
        <h2 className="font-medium">{query.data.production ? "Production checks" : "What production will require"}</h2>
        <p className="text-xs text-muted">
          {query.data.production ? "Blocked items stop a safe open." : "This preview is not a production deploy. Secrets are not shown."}
        </p>
      </div>
      <ul className="divide-y divide-line">
        {query.data.checks.map((check) => (
          <li key={check.id} className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="font-medium">{check.label}</p>
              <p className="text-sm text-muted">{check.detail}</p>
            </div>
            <Pill tone={check.state === "ready" ? "signal" : check.state === "blocked" ? "danger" : "copper"}>
              {check.state === "ready" ? "Ready" : check.state === "blocked" ? "Blocked" : "Dev"}
            </Pill>
          </li>
        ))}
      </ul>
    </section>
  );
}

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
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [response, setResponse] = useState("");
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState("");
  const [catalogError, setCatalogError] = useState("");
  const [erasing, setErasing] = useState(false);

  async function onErase() {
    if (!window.confirm("Erase every symbol, scan, key, and webhook in this studio? This cannot be undone.")) return;
    setErasing(true);
    setError("");
    await eraseStudio();
    setErasing(false);
    await queryClient.invalidateQueries();
  }

  const err = settings.error ?? keys.error;
  if (err) {
    const message = err instanceof Error ? err.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
  }

  const workspaceValue = workspace ?? settings.data?.workspaceName ?? "";
  const hostValue = host ?? settings.data?.domainHost ?? "";
  const domainStatus = settings.data?.domainStatus ?? "none";
  const press = studioPress(settings.data);
  const closeOrigin = press.host;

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
    if (method === "POST" && idempotencyKey.trim()) headers["idempotency-key"] = idempotencyKey.trim();
    const res = await fetch(path.startsWith("/") ? path : `/${path}`, { method, headers, body: payload });
    const text = await res.text();
    const retry = res.headers.get("retry-after");
    setResponse(`${res.status}${retry ? `\nretry-after: ${retry}` : ""}\n${text}`);
  }

  return (
    <div className="space-y-10">
      <div>
        <p className="font-mono text-xs tracking-widest text-signal">DEVELOPERS</p>
        <h1 className="mt-2 font-display text-4xl">Keys and the print host</h1>
        <p className="mt-2 max-w-2xl text-sm text-ink-soft">A tracked symbol is printed on a Sleet hostname, so a workspace can start without registering a domain. Your own hostname is optional, and it replaces the Sleet name only after it is verified.</p>
        {settings.data?.role && settings.data.role !== "owner" ? (
          <p className="mt-3 text-sm text-ink-soft">You are a {settings.data.role} here. The host, keys, and erase stay with the owner.</p>
        ) : null}
      </div>
      <People />
      <Readiness />
      {settings.data?.admin ? (
        <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
          <h2 className="font-medium">Hostnames for every workspace</h2>
          <p className="text-sm text-muted">Add a name only after its DNS points at this deployment. Workspaces then see it in the list below. Removing a name does not rewrite codes already printed.</p>
          <ul className="space-y-2">
            {(settings.data.platformHosts ?? []).map((name) => (
              <li key={name} className="flex items-center justify-between gap-3 border border-line px-3 py-2">
                <span className="font-mono text-sm">{name}</span>
                <Button
                  tone="quiet"
                  className="h-9"
                  onClick={() => {
                    setCatalogError("");
                    void retireHost({ data: name }).then(async (result) => {
                      if ("error" in result && result.error) {
                        setCatalogError(result.error);
                        return;
                      }
                      await queryClient.invalidateQueries({ queryKey: ["settings"] });
                    });
                  }}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              setCatalogError("");
              void publishHost({ data: catalog }).then(async (result) => {
                if ("error" in result && result.error) {
                  setCatalogError(result.error);
                  return;
                }
                setCatalog("");
                await queryClient.invalidateQueries({ queryKey: ["settings"] });
              });
            }}
          >
            <Field label="Add a hostname">
              <Input value={catalog} onChange={(event) => setCatalog(event.target.value)} placeholder="go.sleet.live" />
            </Field>
            <Button tone="ink">Add</Button>
          </form>
          {catalogError ? <p className="text-sm text-danger">{catalogError}</p> : null}
        </section>
      ) : null}
      <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
        <h2 className="font-medium">Sleet hostname</h2>
        <p className="text-sm text-muted">This is the default. Pick one. Changing it does not rewrite a code that is already printed.</p>
        <Field label="Hostname">
          <Select
            value={settings.data?.platformHost ?? ""}
            onChange={(event) => {
              void chooseHost({ data: event.target.value }).then(() => queryClient.invalidateQueries({ queryKey: ["settings"] }));
            }}
          >
            {(settings.data?.platformHosts ?? []).map((name) => (
              <option key={name} value={name}>{name}</option>
            ))}
          </Select>
        </Field>
        <p className="text-sm text-ink-soft">
          {domainStatus === "verified"
            ? <>New prints currently use <span className="font-mono">https://{settings.data?.domainHost}</span> because that hostname is verified.</>
            : <>Prints encode <span className="font-mono">{press.host}/r/…</span>.</>}
        </p>
      </section>
      <section className="space-y-4 border border-line bg-surface p-4 md:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-medium">Your own hostname</h2>
          <Pill tone={domainStatus === "verified" ? "signal" : domainStatus === "pending" ? "copper" : "neutral"}>{domainStatus === "none" ? "optional" : domainStatus}</Pill>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Workspace name">
            <Input value={workspaceValue} onChange={(e) => setWorkspace(e.target.value)} />
          </Field>
          <Field label="Hostname" hint="Optional. Example: go.brand.com. New prints use it only after both checks pass.">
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
          <table className="w-full text-left text-sm">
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
                  <td className="px-3 py-3 font-mono text-xs break-all">{row.path}</td>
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
          <Input className="w-full min-w-0 sm:flex-1" value={path} onChange={(e) => setPath(e.target.value)} />
          <Button tone="ink" disabled={!tryKey.trim()} onClick={() => void send()}>Send</Button>
        </div>
        {method === "POST" ? (
          <Field label="Idempotency-Key" hint="Optional. The same key and body replay for 24 hours. A different body is rejected. A create that never finished can be retried after 60 seconds.">
            <Input value={idempotencyKey} onChange={(e) => setIdempotencyKey(e.target.value)} placeholder="order-1842" />
          </Field>
        ) : null}
        {method !== "GET" ? <Textarea value={body} onChange={(e) => setBody(e.target.value)} className="font-mono" /> : null}
        {response ? <pre className="overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{response}</pre> : null}
      </section>
      <section className="space-y-3 border border-line bg-surface p-4">
        <h2 className="font-display text-2xl">Erase studio data</h2>
        <p className="max-w-xl text-sm text-ink-soft">Deletes symbols, scans, keys, webhooks, and placements for this account. The sign-in itself stays.</p>
        <Button tone="quiet" className="min-h-11 w-full sm:w-auto" disabled={erasing} onClick={() => void onErase()}>
          {erasing ? "Erasing…" : "Erase studio data"}
        </Button>
      </section>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {settings.isLoading ? <p className="text-sm text-muted">Loading workspace…</p> : null}
    </div>
  );
}
