import { hostOk, normalizeHost } from "./domain.ts";

/** Names Sleet operates. Append one when its DNS points at this deployment. */
export const PLATFORM_HOSTS = ["sleet.live"] as const;

/** A verified custom hostname wins. Otherwise the Sleet name stored for the workspace. */
export function printHost(input: { domainStatus: string; domainHost: string; platformHost: string }): { host: string; source: "custom" | "platform" } {
  if (input.domainStatus === "verified" && input.domainHost) {
    return { host: `https://${normalizeHost(input.domainHost)}`, source: "custom" };
  }
  const name = normalizeHost(input.platformHost);
  return { host: `https://${name && hostOk(name) ? name : PLATFORM_HOSTS[0]}`, source: "platform" };
}

export function studioPress(settings: { domainStatus?: string; domainHost?: string; platformHost?: string } | null | undefined): { host: string; domainStatus: "verified" | "platform" } {
  const printed = printHost({
    domainStatus: settings?.domainStatus ?? "",
    domainHost: settings?.domainHost ?? "",
    platformHost: settings?.platformHost ?? "",
  });
  return { host: printed.host, domainStatus: printed.source === "custom" ? "verified" : "platform" };
}

/** `configured` is the SLEET_ADMINS list: emails or user ids, comma-separated. */
export function isPlatformAdmin(userId: string, email: string, configured: string | undefined): boolean {
  const allowed = (configured ?? "").split(",").map((item) => item.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) return false;
  if (allowed.includes(userId.trim().toLowerCase())) return true;
  const mail = email.trim().toLowerCase();
  return Boolean(mail) && allowed.includes(mail);
}
