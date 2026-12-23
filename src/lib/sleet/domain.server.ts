import { Resolver } from "node:dns/promises";
import { hostProofOk } from "./scan-token";
import { pinnedFetch } from "./guard.server";

export async function txtRecords(name: string): Promise<string[]> {
  const resolver = new Resolver();
  resolver.setServers(["1.1.1.1", "8.8.8.8"]);
  const rows = await resolver.resolveTxt(name);
  return rows.map((parts) => parts.join(""));
}

/** True only when https://host answers with this studio's proof. Redirects do not count. The socket is pinned to the resolved address. */
export async function studioOpened(host: string, token: string): Promise<boolean> {
  const result = await pinnedFetch(`https://${host}/api/sleet/host`, { timeoutMs: 4000 });
  if ("error" in result || result.status !== 200) return false;
  try {
    const body = JSON.parse(result.body) as { sleet?: unknown };
    return hostProofOk(host, token, typeof body.sleet === "string" ? body.sleet : "");
  } catch {
    return false;
  }
}