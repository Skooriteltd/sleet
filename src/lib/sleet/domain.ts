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

export type TxtCheck = "" | "match" | "missing" | "mismatch";
export type OpenCheck = "" | "open" | "closed";

export function asTxtCheck(value: string): TxtCheck {
  return value === "match" || value === "missing" || value === "mismatch" ? value : "";
}

export function asOpenCheck(value: string): OpenCheck {
  return value === "open" || value === "closed" ? value : "";
}

/** Verified only when the workspace owns the name and the name opens this studio. */
export function hostVerdict(txt: TxtCheck, open: OpenCheck): "pending" | "verified" {
  return txt === "match" && open === "open" ? "verified" : "pending";
}

export function txtLine(txt: TxtCheck): string {
  if (txt === "match") return "Matches this workspace.";
  if (txt === "mismatch") return "The record is there, but it does not match.";
  if (txt === "missing") return "Not published yet.";
  return "Not checked.";
}

export function openLine(open: OpenCheck): string {
  if (open === "open") return "This studio answered.";
  if (open === "closed") return "The name does not open this studio.";
  return "Not checked.";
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
