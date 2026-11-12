import { isHttpUrl, withUtm, type CodeRow, type Kind, type Utm } from "./model.ts";
import { pickMarket, type MarketRule } from "./market.ts";

export const WEBHOOK_MAX_ATTEMPTS = 5;

/** Seconds until the next try. Null means the job should be dropped. */
export function webhookBackoffSeconds(attempts: number): number | null {
  if (attempts >= WEBHOOK_MAX_ATTEMPTS) return null;
  const steps = [30, 120, 600, 1800];
  return steps[Math.max(0, attempts - 1)] ?? 1800;
}

export function pickDestination(
  code: Pick<CodeRow, "iosUrl" | "androidUrl" | "desktopUrl" | "payload">,
  ua: { os: string; device: string },
): string {
  if (ua.os === "iOS" && code.iosUrl) return code.iosUrl;
  if (ua.os === "Android" && code.androidUrl) return code.androidUrl;
  if (ua.device === "desktop" && code.desktopUrl) return code.desktopUrl;
  return code.payload.url;
}

/** A redirect the resolver is allowed to send. Anything else stays on the landing page. */
export function httpRedirect(
  code: Pick<CodeRow, "iosUrl" | "androidUrl" | "desktopUrl" | "payload"> & {
    routes?: MarketRule[];
    kind?: Kind;
  },
  ua: { os: string; device: string },
  utm: Utm,
  market?: { lang: string; region: string; linkType?: string },
): string | null {
  const device = code.kind === "gs1" ? "" : pickDestination(code, ua);
  const fallback = code.kind === "gs1" ? "" : code.payload.url;
  const routed = market ? pickMarket(code.routes ?? [], { ...market, linkType: market.linkType ?? "" }) : null;
  const chosen = device && device !== code.payload.url ? device : routed || device || fallback;
  const dest = withUtm(chosen, utm);
  return isHttpUrl(dest) ? dest : null;
}
