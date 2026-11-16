import { Resolver } from "node:dns/promises";
import { hostProofOk } from "./scan-token";
import { assertPublicWebhook } from "./guard.server";

export async function txtRecords(name: string): Promise<string[]> {
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  const rows = await resolver.resolveTxt(name);
  return rows.map((parts) => parts.join(""));
}

/** True only when https://host answers with this studio's proof. Redirects do not count. */
export async function studioOpened(host: string, token: string): Promise<boolean> {
  const url = `https://${host}/api/sleet/host`;
  if (await assertPublicWebhook(url)) return false;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4000);
  try {
    const res = await fetch(url, { redirect: "manual", signal: ctrl.signal, headers: { accept: "application/json" } });
    if (res.status !== 200) return false;
    const body = (await res.json().catch(() => null)) as { sleet?: unknown } | null;
    return hostProofOk(host, token, typeof body?.sleet === "string" ? body.sleet : "");
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
