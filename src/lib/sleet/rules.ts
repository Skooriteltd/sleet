import { isHttpUrl, withUtm, type CodeRow, type Kind, type Utm } from "./model.ts";
import { matchMarket, type MarketRule } from "./market.ts";
import { marketKey } from "./report.ts";

export const WEBHOOK_MAX_ATTEMPTS = 5;

/** Seconds until the next try. Null means the job should be dropped. */
export function webhookBackoffSeconds(attempts: number): number | null {
  if (attempts >= WEBHOOK_MAX_ATTEMPTS) return null;
  const steps = [30, 120, 600, 1800];
  return steps[Math.max(0, attempts - 1)] ?? 1800;
}

/** Hook ids already stored on a job after a partial success. */
export function deliveredHookIds(payload: unknown): string[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return [];
  const raw = (payload as { _delivered?: unknown })._delivered;
  if (!Array.isArray(raw)) return [];
  const ids: string[] = [];
  for (const id of raw) {
    if (typeof id === "string" && id.length > 0 && id.length <= 80 && !ids.includes(id)) ids.push(id);
    if (ids.length >= 50) break;
  }
  return ids;
}

export function pendingWebhookIds(hookIds: readonly string[], deliveredIds: readonly string[]): string[] {
  const done = new Set(deliveredIds);
  return hookIds.filter((id) => !done.has(id));
}

/** Keep the event body and record which endpoints already accepted it. */
export function withDelivered(payload: unknown, ids: readonly string[]): Record<string, unknown> {
  const base: Record<string, unknown> =
    payload && typeof payload === "object" && !Array.isArray(payload)
      ? { ...(payload as Record<string, unknown>) }
      : { data: payload };
  base._delivered = deliveredHookIds({ _delivered: [...ids] });
  return base;
}

/** The JSON a receiver sees. Job bookkeeping stays off the body. */
export function webhookEnvelope(
  event: string,
  data: unknown,
  createdAt: string,
  fallbackId: string,
): { id: string; body: string } {
  const record = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const wrapped = Boolean(record && "id" in record && "data" in record);
  const id = wrapped && typeof record?.id === "string" && record.id ? record.id : fallbackId;
  return {
    id,
    body: JSON.stringify({
      id,
      type: event,
      created_at: createdAt,
      data: wrapped ? record?.data : data,
    }),
  };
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

type RouteCode = Pick<CodeRow, "iosUrl" | "androidUrl" | "desktopUrl" | "payload"> & {
  routes?: MarketRule[];
  kind?: Kind;
};

/** The page that opened, without storing that page's address on the scan. */
export function chooseRoute(
  code: RouteCode,
  ua: { os: string; device: string },
  utm: Utm,
  market?: { lang: string; region: string; linkType?: string },
): { dest: string | null; key: string } {
  const devicePick = code.kind === "gs1" ? "" : pickDestination(code, ua);
  const fallback = code.kind === "gs1" ? "" : code.payload.url;
  const marketHit = market ? matchMarket(code.routes ?? [], { ...market, linkType: market.linkType ?? "" }) : null;
  const deviceWins = Boolean(devicePick && devicePick !== code.payload.url);
  const chosen = deviceWins ? devicePick : marketHit?.url || devicePick || fallback;
  const dest = withUtm(chosen, utm);
  const http = isHttpUrl(dest) ? dest : null;
  if (!http) return { dest: null, key: "" };
  if (deviceWins) {
    if (ua.os === "iOS" && code.iosUrl) return { dest: http, key: "ios" };
    if (ua.os === "Android" && code.androidUrl) return { dest: http, key: "android" };
    if (ua.device === "desktop" && code.desktopUrl) return { dest: http, key: "desktop" };
  }
  if (!deviceWins && marketHit) return { dest: http, key: marketKey(marketHit) };
  return { dest: http, key: "default" };
}

/** A redirect the resolver is allowed to send. Anything else stays on the landing page. */
export function httpRedirect(
  code: RouteCode,
  ua: { os: string; device: string },
  utm: Utm,
  market?: { lang: string; region: string; linkType?: string },
): string | null {
  return chooseRoute(code, ua, utm, market).dest;
}

export function configuredRouteKeys(code: RouteCode): string[] {
  const keys: string[] = [];
  if (code.kind !== "gs1") {
    if (code.iosUrl && isHttpUrl(code.iosUrl) && code.iosUrl !== code.payload.url) keys.push("ios");
    if (code.androidUrl && isHttpUrl(code.androidUrl) && code.androidUrl !== code.payload.url) keys.push("android");
    if (code.desktopUrl && isHttpUrl(code.desktopUrl) && code.desktopUrl !== code.payload.url) keys.push("desktop");
    if (isHttpUrl(code.payload.url)) keys.push("default");
  }
  for (const rule of code.routes ?? []) keys.push(marketKey(rule));
  return [...new Set(keys)];
}

export function routeAddress(code: RouteCode, key: string): string {
  if (key === "ios") return code.iosUrl;
  if (key === "android") return code.androidUrl;
  if (key === "desktop") return code.desktopUrl;
  if (key === "default" && code.kind !== "gs1") return code.payload.url;
  const rule = (code.routes ?? []).find((item) => marketKey(item) === key);
  return rule?.url ?? "";
}