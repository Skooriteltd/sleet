const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;

export function normalizeHost(value: string): string {
  return value.trim().toLowerCase().replace(/\.$/, "").replace(/^https?:\/\//, "").split("/")[0]?.split(":")[0] ?? "";
}

export function hostOk(value: string): boolean {
  const host = normalizeHost(value);
  if (!host || host.length > 253 || !HOST.test(host)) return false;
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return false;
  if (host.endsWith(".internal") || host.endsWith(".invalid")) return false;
  return true;
}

export function challengeName(host: string): string {
  return `_sleet.${normalizeHost(host)}`;
}

export function txtMatches(records: string[], token: string): boolean {
  const want = token.trim();
  if (!want) return false;
  return records.some((row) => row.trim() === want);
}

export function isHomepage(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    return url.pathname.replace(/\/+$/, "") === "";
  } catch {
    return false;
  }
}
