import { hostOk, normalizeHost } from "./domain";
import { domainTokenForHost } from "./data.server";
import { hostProof } from "./scan-token";

export async function handleHostProbe(request: Request): Promise<Response> {
  const host = normalizeHost(request.headers.get("host") ?? "");
  if (!hostOk(host)) return new Response(null, { status: 404 });
  const token = await domainTokenForHost(host);
  if (!token) return new Response(null, { status: 404 });
  return Response.json({ sleet: hostProof(host, token) }, { headers: { "cache-control": "no-store" } });
}
