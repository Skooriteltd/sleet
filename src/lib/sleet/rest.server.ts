import {
  authenticateKey,
  bulkLinks,
  codeStats,
  createCodeForUser,
  createTouchpoint,
  createWebhook,
  deleteCodeForUser,
  deleteWebhook,
  closeScan,
  getCode,
  getSettings,
  listCodes,
  listScans,
  listTouchpoints,
  listWebhooks,
  overview,
  setCodeStatus,
  updateCodeForUser,
  addDrop,
  type TouchInput,
} from "./data.server";
import { emitEvent, testWebhook } from "./hooks.server";
import { scanTokenOk } from "./scan-token";
import { sanitizeRules } from "./market";
import { API_CATALOG, emptyPayload, hasScope, isKind, nativeContent, normalizePayload, sanitizeDesign, symbolPath, type CodeInput, type CodeRow, type CodeStatus, type Kind, type Scope } from "./model";
import { clampLimit } from "./page";
import { renderQrPng } from "./qr-png.server";
import { renderQrSvg } from "./qr-svg";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function fail(status: number, code: string, message: string) {
  return json({ error: { code, message } }, status);
}

function cors(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-allow-headers", "authorization, content-type");
  headers.set("access-control-allow-methods", "GET, POST, PATCH, DELETE, OPTIONS");
  return new Response(res.body, { status: res.status, headers });
}

function apiCode(code: CodeRow, base: string) {
  return {
    id: code.id,
    name: code.name,
    slug: code.slug,
    short_url: code.tracked ? `${base}${symbolPath(code)}` : null,
    kind: code.kind,
    tracked: code.tracked,
    status: code.status,
    effective_status: code.effective,
    destination: code.destination,
    gtin: code.gtin,
    gs1_lot: code.gs1Lot,
    gs1_serial: code.gs1Serial,
    routes: code.routes,
    payload: code.payload,
    design: code.design,
    rules: {
      expires_at: code.expiresAt,
      active_from: code.activeFrom,
      scan_limit: code.scanLimit,
      has_password: code.hasPassword,
      ios_url: code.iosUrl,
      android_url: code.androidUrl,
      desktop_url: code.desktopUrl,
      utm: { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign },
      expired_message: code.expiredMessage,
    },
    touchpoint_id: code.touchpointId,
    tags: code.tags.split(",").map((t) => t.trim()).filter(Boolean),
    scan_count: code.scanCount,
    unique_count: code.uniqueCount,
    created_at: code.createdAt,
    updated_at: code.updatedAt,
  };
}

function symbolText(code: CodeRow, base: string): string {
  const utm = { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign };
  if (code.tracked) return `${base}${symbolPath(code)}`;
  return nativeContent(code.kind, code.payload, utm);
}

function has(body: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toInput(body: Record<string, unknown>, existing?: CodeRow): CodeInput {
  const kind = (isKind(str(body.kind)) ? str(body.kind) : (existing?.kind ?? "link")) as Kind;
  const payload = normalizePayload({
    ...(existing?.payload ?? emptyPayload()),
    ...(body.payload && typeof body.payload === "object" ? body.payload : {}),
  });
  if (typeof body.destination === "string") payload.url = body.destination;
  const tags = Array.isArray(body.tags)
    ? body.tags.map(String).join(", ")
    : typeof body.tags === "string"
      ? body.tags
      : (existing?.tags ?? "");
  const utm = body.utm && typeof body.utm === "object" ? (body.utm as Record<string, unknown>) : {};
  let passwordAction: CodeInput["passwordAction"] = "keep";
  if (body.clear_password === true) passwordAction = "clear";
  else if (typeof body.password === "string" && body.password.length) passwordAction = "set";
  const scanRaw = has(body, "scan_limit") ? body.scan_limit : (existing?.scanLimit ?? null);
  const scanNumber = scanRaw == null || scanRaw === "" ? null : Number(scanRaw);
  const locked = kind === "smart" || kind === "gs1";
  const fallbackTracked = kind === "link" || locked;
  return {
    name: has(body, "name") ? str(body.name) : (existing?.name ?? ""),
    kind,
    tracked: locked ? true : has(body, "tracked") ? Boolean(body.tracked) : (existing?.tracked ?? fallbackTracked),
    slug: has(body, "slug") ? str(body.slug) : (existing?.slug ?? ""),
    touchpointId: has(body, "touchpoint_id")
      ? body.touchpoint_id
        ? String(body.touchpoint_id)
        : null
      : (existing?.touchpointId ?? null),
    payload,
    design: sanitizeDesign({
      ...(existing?.design ?? {}),
      ...(body.design && typeof body.design === "object" ? (body.design as object) : {}),
    }),
    iosUrl: has(body, "ios_url") ? str(body.ios_url) : (existing?.iosUrl ?? ""),
    androidUrl: has(body, "android_url") ? str(body.android_url) : (existing?.androidUrl ?? ""),
    desktopUrl: has(body, "desktop_url") ? str(body.desktop_url) : (existing?.desktopUrl ?? ""),
    utmSource: has(utm, "source") ? str(utm.source) : has(body, "utm_source") ? str(body.utm_source) : (existing?.utmSource ?? ""),
    utmMedium: has(utm, "medium") ? str(utm.medium) : has(body, "utm_medium") ? str(body.utm_medium) : (existing?.utmMedium ?? ""),
    utmCampaign: has(utm, "campaign") ? str(utm.campaign) : has(body, "utm_campaign") ? str(body.utm_campaign) : (existing?.utmCampaign ?? ""),
    expiresAt: has(body, "expires_at") ? (body.expires_at ? String(body.expires_at) : null) : (existing?.expiresAt ?? null),
    activeFrom: has(body, "active_from") ? (body.active_from ? String(body.active_from) : null) : (existing?.activeFrom ?? null),
    scanLimit: scanNumber != null && Number.isFinite(scanNumber) ? scanNumber : null,
    expiredMessage: has(body, "expired_message") ? str(body.expired_message) : (existing?.expiredMessage ?? ""),
    tags,
    passwordAction,
    password: typeof body.password === "string" ? body.password : "",
    gtin: has(body, "gtin") ? str(body.gtin) : (existing?.gtin ?? ""),
    gs1Lot: has(body, "gs1_lot") ? str(body.gs1_lot) : has(body, "lot") ? str(body.lot) : (existing?.gs1Lot ?? ""),
    gs1Serial: has(body, "gs1_serial") ? str(body.gs1_serial) : has(body, "serial") ? str(body.serial) : (existing?.gs1Serial ?? ""),
    routes: has(body, "routes") ? sanitizeRules(body.routes) : (existing?.routes ?? []),
  };
}

function touchInput(body: Record<string, unknown>): TouchInput {
  return {
    name: str(body.name),
    medium: str(body.medium) || "other",
    venue: str(body.venue),
    city: str(body.city),
    status: str(body.status) || "draft",
    printQty: Number(body.print_qty ?? 0),
    notes: str(body.notes),
    startsOn: str(body.starts_on),
    endsOn: str(body.ends_on),
  };
}

async function baseFor(userId: string, request: Request) {
  const settings = await getSettings(userId);
  if (settings.domainStatus === "verified" && settings.domainHost) return `https://${settings.domainHost}`;
  return new URL(request.url).origin;
}

export async function handleApi(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return cors(new Response(null, { status: 204 }));
  try {
    return cors(await route(request));
  } catch (error) {
    console.error("[sleet] api", error);
    return cors(fail(500, "internal", "Request failed."));
  }
}

async function route(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const seg = url.pathname.replace(/\/+$/, "").split("/").filter(Boolean).slice(2);
  if (request.method === "GET" && seg.length === 0) {
    return json({
      name: "Sleet",
      version: "v1",
      auth: "Authorization: Bearer slt_live_…",
      notes: [
        "Keys are scoped. codes:write includes read. analytics:detail includes summary.",
        "Scan rows never include an IP address. Uniqueness is a keyed fingerprint. The raw address is not stored.",
        "Dynamic symbols encode https://{verified-host}/r/{slug}. A GS1 Digital Link encodes https://{verified-host}/01/{gtin}. Claim the host and publish the TXT record before you print.",
        "Send Accept: application/linkset+json on a GS1 path to read typed links. That request is not a scan.",
        "Market routing uses Accept-Language. A country comes from the edge header when one is present, otherwise from the region subtag of that language. Neither is stored.",
        "A redirect carries sleet_scan. POST /api/v1/scans/{id}/outcome with that token to close the visit.",
      ],
      endpoints: API_CATALOG,
    });
  }

  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";

  if (seg[0] === "scans" && seg[2] === "outcome" && request.method === "POST" && seg[1]) {
    const body = await request.json().catch(() => null);
    const kind = typeof body?.kind === "string" ? body.kind : "";
    const presented = typeof body?.token === "string" ? body.token : "";
    const auth = token ? await authenticateKey(token) : null;
    let userId: string | undefined;
    if (auth) {
      if (!hasScope(auth.scopes, "analytics:detail")) return fail(403, "forbidden", "This key is missing the analytics:detail scope.");
      userId = auth.userId;
    } else if (!scanTokenOk(seg[1], presented)) {
      return fail(401, "unauthorized", "Send the sleet_scan token, or a key with analytics:detail.");
    }
    const closed = await closeScan(seg[1], kind, userId);
    if ("error" in closed) return fail(closed.error === "Unknown scan." ? 404 : 400, "invalid", closed.error ?? "Invalid.");
    if (closed.created) {
      await emitEvent(closed.userId, "scan.converted", { scan_id: seg[1], code_id: closed.codeId, kind: closed.kind }, request);
    }
    return json({ scan_id: seg[1], kind: closed.kind, created: closed.created });
  }

  const auth = token ? await authenticateKey(token) : null;
  if (!auth) return fail(401, "unauthorized", "Send Authorization: Bearer slt_live_…");

  const need = (scope: Scope) => {
    if (!hasScope(auth.scopes, scope)) return fail(403, "forbidden", `This key is missing the ${scope} scope.`);
    return null;
  };

  const method = request.method;
  const base = await baseFor(auth.userId, request);

  if (seg[0] === "me" && method === "GET") {
    const settings = await getSettings(auth.userId);
    return json({
      workspace_name: settings.workspaceName,
      public_base: settings.domainStatus === "verified" && settings.domainHost ? `https://${settings.domainHost}` : base,
      domain_host: settings.domainHost,
      domain_status: settings.domainStatus,
      scopes: auth.scopes,
    });
  }

  if (seg[0] === "analytics" && seg.length === 1 && method === "GET") {
    const denied = need("analytics:read");
    if (denied) return denied;
    const data = await overview(auth.userId);
    return json({
      active_codes: data.activeCodes,
      scans_7d: data.scans7,
      unique_7d: data.unique7,
      expiring_soon: data.expiringSoon,
      offline_yield: data.offlineYield,
      distributed: data.distributed,
      series: data.series,
      top: data.top,
      devices: data.devices,
      attention: data.attention,
    });
  }

  if (seg[0] === "codes" && seg[1] === "bulk" && method === "POST") {
    const denied = need("codes:write");
    if (denied) return denied;
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const urls = Array.isArray(body.urls) ? body.urls.map(String) : [];
    const result = await bulkLinks(auth.userId, urls);
    if ("error" in result && result.error) return fail(400, "invalid", result.error);
    return json({ data: (result.created ?? []).map((c) => apiCode(c, base)), errors: result.errors ?? [] }, 201);
  }

  if (seg[0] === "codes" && seg.length === 1 && method === "GET") {
    const denied = need("codes:read");
    if (denied) return denied;
    const page = await listCodes(auth.userId, {
      limit: clampLimit(url.searchParams.get("limit"), 40),
      cursor: url.searchParams.get("cursor"),
      q: url.searchParams.get("q") ?? "",
    });
    return json({ data: page.codes.map((c) => apiCode(c, base)), next_cursor: page.nextCursor });
  }

  if (seg[0] === "codes" && seg.length === 1 && method === "POST") {
    const denied = need("codes:write");
    if (denied) return denied;
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const result = await createCodeForUser(auth.userId, toInput(body));
    if (!("code" in result)) return fail(400, "invalid", result.error);
    return json({ data: apiCode(result.code, base) }, 201);
  }

  if (seg[0] === "codes" && seg.length >= 2 && seg[1] !== "bulk") {
    const id = seg[1] ?? "";
    const code = await getCode(auth.userId, id);
    if (!code) return fail(404, "not_found", "Symbol not found.");
    const tail = seg[2] ?? "";

    if (tail === "image.svg" && method === "GET") {
      const denied = need("codes:read");
      if (denied) return denied;
      const svg = await renderQrSvg(symbolText(code, base), code.design);
      return new Response(svg, { headers: { "content-type": "image/svg+xml", "cache-control": "no-store" } });
    }
    if (tail === "image.png" && method === "GET") {
      const denied = need("codes:read");
      if (denied) return denied;
      const png = await renderQrPng(symbolText(code, base), code.design);
      return new Response(Buffer.from(png), { headers: { "content-type": "image/png", "cache-control": "no-store" } });
    }
    if (tail === "analytics" && method === "GET") {
      const denied = need("analytics:read");
      if (denied) return denied;
      const stats = await codeStats(auth.userId, id);
      return json({ series: stats.series, outcomes: stats.outcomes, devices: stats.devices });
    }
    if (tail === "scans" && method === "GET") {
      const denied = need("analytics:detail");
      if (denied) return denied;
      const page = await listScans(auth.userId, id, {
        limit: clampLimit(url.searchParams.get("limit"), 40),
        cursor: url.searchParams.get("cursor"),
      });
      return json({ data: page.scans, next_cursor: page.nextCursor });
    }
    if (!tail && method === "GET") {
      const denied = need("codes:read");
      if (denied) return denied;
      return json({ data: apiCode(code, base) });
    }
    if (!tail && method === "PATCH") {
      const denied = need("codes:write");
      if (denied) return denied;
      const body = await readBody(request);
      if (body instanceof Response) return body;
      if (typeof body.status === "string" && ["active", "paused", "archived", "expired"].includes(body.status) && Object.keys(body).length === 1) {
        const result = await setCodeStatus(auth.userId, id, body.status as CodeStatus);
        if (!result.code) return fail(404, "not_found", result.error ?? "Symbol not found.");
        return json({ data: apiCode(result.code, base) });
      }
      const result = await updateCodeForUser(auth.userId, id, toInput(body, code));
      if (!("code" in result)) return fail(400, "invalid", result.error);
      return json({ data: apiCode(result.code, base) });
    }
    if (!tail && method === "DELETE") {
      const denied = need("codes:write");
      if (denied) return denied;
      const ok = await deleteCodeForUser(auth.userId, id);
      if (!ok) return fail(404, "not_found", "Symbol not found.");
      return json({ deleted: true });
    }
  }

  if (seg[0] === "touchpoints" && seg.length === 1 && method === "GET") {
    const denied = need("codes:read");
    if (denied) return denied;
    const rows = await listTouchpoints(auth.userId);
    return json({ data: rows });
  }
  if (seg[0] === "touchpoints" && seg.length === 1 && method === "POST") {
    const denied = need("codes:write");
    if (denied) return denied;
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const result = await createTouchpoint(auth.userId, touchInput(body));
    if (!("touchpoint" in result)) return fail(400, "invalid", result.error);
    return json({ data: result.touchpoint }, 201);
  }
  if (seg[0] === "touchpoints" && seg[2] === "drops" && method === "POST") {
    const denied = need("codes:write");
    if (denied) return denied;
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const result = await addDrop(auth.userId, seg[1] ?? "", {
      qty: Number(body.qty ?? 0),
      placedOn: str(body.placed_on),
      note: str(body.note),
    });
    if ("error" in result && result.error) return fail(400, "invalid", result.error);
    return json({ data: result }, 201);
  }

  if (seg[0] === "webhooks" && seg.length === 1 && method === "GET") {
    const denied = need("webhooks:write");
    if (denied) return denied;
    const rows = await listWebhooks(auth.userId);
    return json({ data: rows.map((w) => ({ ...w, secret: `${w.secret.slice(0, 10)}…` })) });
  }
  if (seg[0] === "webhooks" && seg.length === 1 && method === "POST") {
    const denied = need("webhooks:write");
    if (denied) return denied;
    const body = await readBody(request);
    if (body instanceof Response) return body;
    const events = Array.isArray(body.events) ? body.events.map(String) : ["scan.recorded"];
    const result = await createWebhook(auth.userId, str(body.url), events);
    if ("error" in result && result.error) return fail(400, "invalid", result.error);
    return json({ data: result.webhook ?? null }, 201);
  }
  if (seg[0] === "webhooks" && seg[2] === "test" && method === "POST") {
    const denied = need("webhooks:write");
    if (denied) return denied;
    const result = await testWebhook(auth.userId, seg[1] ?? "");
    if ("error" in result && result.error) return fail(404, "not_found", result.error);
    return json({ ok: true });
  }
  if (seg[0] === "webhooks" && seg.length === 2 && method === "DELETE") {
    const denied = need("webhooks:write");
    if (denied) return denied;
    const ok = await deleteWebhook(auth.userId, seg[1] ?? "");
    if (!ok) return fail(404, "not_found", "Webhook not found.");
    return json({ deleted: true });
  }

  return fail(404, "not_found", "No such endpoint. GET /api/v1 lists them.");
}

async function readBody(request: Request): Promise<Record<string, unknown> | Response> {
  const text = await request.text();
  if (text.length > 100_000) return fail(413, "too_large", "Body is too large.");
  if (!text) return {};
  try {
    const value = JSON.parse(text) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return fail(400, "invalid", "JSON object expected.");
    return value as Record<string, unknown>;
  } catch {
    return fail(400, "invalid", "Invalid JSON.");
  }
}
