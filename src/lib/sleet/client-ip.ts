/**
 * The client address only when the platform set it.
 * On Vercel, `x-real-ip` is the edge's value. Off Vercel it is ignored unless
 * SLEET_TRUST_PROXY=1. The forwarded-for list is never trusted: callers can prepend it.
 */
export function trustedClientIp(
  headers: { get(name: string): string | null },
  env: { vercel: boolean; trustProxy: boolean },
): string {
  if (!env.vercel && !env.trustProxy) return "";
  const real = headers.get("x-real-ip")?.trim() ?? "";
  if (!real || real.length > 64 || /[\s,]/.test(real)) return "";
  return real;
}

/**
 * The host the visitor actually used, for a custom-domain lookup.
 * `x-forwarded-host` is ignored unless the platform set it. A caller can
 * otherwise attach another studio's verified host and write scans there.
 */
export function trustedRequestHost(
  urlHost: string,
  headers: { get(name: string): string | null },
  env: { vercel: boolean; trustProxy: boolean },
): string {
  const forwarded = env.vercel || env.trustProxy ? (headers.get("x-forwarded-host")?.split(",")[0]?.trim() ?? "") : "";
  const raw = forwarded || urlHost;
  return raw.toLowerCase().replace(/\.$/, "").replace(/:\d+$/, "");
}
