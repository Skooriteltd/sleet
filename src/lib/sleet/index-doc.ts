import { SOCIAL_HOSTS, YOUTUBE_HOSTS } from "./claims.ts";
import { GS1_LINK_TYPES } from "./gs1.ts";
import { API_CATALOG, KIND_LABEL, SCOPES, type Kind } from "./model.ts";
import { STUDIO_LIMITS, ledgerLine, retentionDays } from "./runtime.ts";

const KIND_FIELDS: Record<Kind, string> = {
  link: "payload.url is a full http or https address. tracked defaults to true, so the ink stays while the address can change.",
  video: `payload.url is https on ${YOUTUBE_HOSTS.join(", ")}. Always tracked.`,
  social: `payload.url is https on ${SOCIAL_HOSTS.join(", ")}. Always tracked.`,
  place: "payload.placeName and payload.url (https maps link). payload.address is optional. Tracked by default.",
  smart: "Always tracked. payload.url is the fallback. ios_url, android_url, and desktop_url are optional http(s) addresses. At least one address is required.",
  offer: "payload.offerTitle and payload.offerCode. payload.url is an optional https page. payload.offerNote is optional. Tracked by default. A later edit changes what the phone shows, not the printed path.",
  vcard: "At least one of payload.firstName, payload.lastName, or payload.org. Optional: title, phone, email, address.",
  event: "payload.eventTitle. Optional payload.location, payload.start, payload.end, and payload.details. Send start and end as the clock time you want on the calendar.",
  wifi: "payload.ssid. Optional payload.wifiPassword, payload.security (WPA by default), and payload.hidden.",
  text: "payload.text.",
  phone: "payload.phone. Scanning starts a call.",
  sms: "payload.phone. Optional payload.message.",
  email: "payload.email. Optional payload.subject and payload.body.",
  gs1: `Always tracked. gtin with a valid check digit. Optional gs1_lot and gs1_serial, each 1–20 characters without spaces or slashes. routes must include one product page: { "linkType": "gs1:pip", "url": "https://…" }. Other linkType values: ${GS1_LINK_TYPES.map((row) => row.id).join(", ")}.`,
};

/** What GET /api/v1 returns. A partner should be able to integrate from this object alone. */
export function publicIndex(env: Record<string, string | undefined> = process.env, origin = "") {
  const root = origin.replace(/\/$/, "");
  const example = {
    name: "Spring landing",
    kind: "link",
    tracked: true,
    payload: { url: "https://example.com/spring" },
  };
  const curl = [
    `curl -sS -X POST ${root}/api/v1/codes \\`,
    `  -H "Authorization: Bearer $SLEET_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Idempotency-Key: spring-landing-1" \\`,
    `  -d '${JSON.stringify(example)}'`,
  ].join("\n");
  return {
    name: "Sleet",
    version: "v1",
    base: "/api/v1",
    about:
      "Sleet is symbol management and intelligence infrastructure. This API is the registry: create a symbol, change where it resolves after it is printed, and read the scan record.",
    contract: "This response is the contract. The Developers page shows the same fields and does not add any.",
    curl,
    auth: {
      header: "Authorization: Bearer slt_live_…",
      obtain:
        "Keys are not created by the API. Sign in, open Developers, and create one. The full secret is shown once and stored only as a hash. Revoke it on that same page.",
      keep: "Put the key on your server. This API allows any browser origin, so a key in a website or an app binary can be copied.",
      scopes: SCOPES.map((scope) => ({ id: scope.id, detail: scope.detail })),
      implies: "codes:write includes codes:read. analytics:detail includes analytics:read.",
    },
    limits: {
      requests_per_key_per_minute: 60,
      unauthenticated_reads_per_minute: 30,
      over_limit: "429 with error.code rate_limited and a Retry-After header, in seconds.",
      symbols: STUDIO_LIMITS.symbols,
      bulk_urls: 25,
      page: "limit is 1–100 and defaults to 40. Lists return next_cursor. Pass it back as cursor. Stop when next_cursor is null.",
      body_bytes: 100000,
      keys: STUDIO_LIMITS.keys,
      webhooks: STUDIO_LIMITS.webhooks,
    },
    errors: {
      shape: { error: { code: "invalid", message: "What to change." } },
      codes: [
        "unauthorized",
        "forbidden",
        "not_found",
        "invalid",
        "not_ready",
        "too_large",
        "rate_limited",
        "idempotency_conflict",
        "idempotency_in_progress",
        "internal",
      ],
    },
    idempotency:
      "Send Idempotency-Key on POST creates (codes, bulk, campaigns, touchpoints, webhooks). Printable ASCII, 128 characters or fewer. The same key and body replay for 24 hours. A different body is 409 idempotency_conflict. A create that never finished can be retried with the same key and body after 60 seconds; before that the response is 409 idempotency_in_progress.",
    create: {
      method: "POST",
      path: "/api/v1/codes",
      scope: "codes:write",
      content_type: "application/json",
      required: ["name"],
      shared: [
        "name (80 characters or fewer)",
        "kind",
        "tracked",
        "slug (lowercase letters, numbers, hyphens; omit to let Sleet choose)",
        "tags (string or array)",
        "design.fg, design.bg, design.eye as hex. design.ecc is L, M, Q, or H. design.margin is the quiet zone in modules; print files need 4.",
        "expires_at and active_from as ISO timestamps",
        "scan_limit as a positive number",
        "password, at least 8 characters, tracked symbols only. clear_password: true removes it.",
        "utm.source, utm.medium, utm.campaign",
        "next_url and switch_at together, for one future destination on a tracked link, smart link, place, video, or social symbol",
        "touchpoint_id and campaign_id",
      ],
      kinds: KIND_FIELDS,
      labels: KIND_LABEL,
      example,
      success: "201 { data }. data.id is the symbol. data.short_url is the address encoded in a tracked file, or null when print.ready is false. data.print.reason says why. data.scan_count and data.unique_count are lifetime totals.",
      edit: "PATCH /api/v1/codes/:id with the same fields. The slug does not change unless you send a new one. A static symbol's payload is already in the ink.",
      bulk: "POST /api/v1/codes/bulk { urls: [\"https://…\"] } creates up to 25 tracked links. 201 { data, errors }.",
    },
    files: {
      paths: ["GET /api/v1/codes/:id/image.svg", "GET /api/v1/codes/:id/image.png", "GET /api/v1/codes/:id/image.pdf"],
      scope: "codes:read",
      rule: "A tracked file is served when the studio has a Sleet hostname or a verified custom hostname, and the quiet zone is at least 4 modules. Otherwise 409 not_ready. A static file is the payload itself, not a short link. Files are drawn on each request and sent with cache-control: no-store, so download once.",
    },
    scans: {
      rows: "GET /api/v1/codes/:id/scans",
      scope: "analytics:detail",
      fields: ["id", "scanned_at", "device", "os", "browser", "is_unique", "outcome", "referrer", "locale", "country", "region", "city", "route_key", "story"],
      absent: "The raw network address and the visitor hash are not in this response. story is an English sentence in UTC. The other fields are the source of truth.",
      unique: "is_unique is one device and network on that symbol, not a named person. A return visit is not counted again.",
      retention: ledgerLine(retentionDays(env)),
      analytics: "GET /api/v1/analytics, /api/v1/codes/:id/analytics, and /api/v1/campaigns/:id/analytics. Query preset=7, 30, or 90, or from and to as YYYY-MM-DD. The default window is 14 days. scans_7d is always the last seven days. These are totals, not rows. Scope analytics:read.",
      close: "A redirect adds sleet_scan to the destination. It is scanId.signature. POST /api/v1/scans/{scanId}/outcome with { kind, token } where token is the signature and kind is review, signup, or add_to_cart. No API key is required for that token. A key with analytics:detail can close the scan without it.",
    },
    webhooks: {
      create: "POST /api/v1/webhooks { url, events }. url must be a public https address. events are scan.recorded, scan.converted, and code.expired. Omit events to receive scan.recorded. The signing secret is returned once on create and is truncated on later lists.",
      scope: "webhooks:write",
      delivery: {
        headers: ["content-type: application/json", "x-sleet-event", "x-sleet-timestamp (unix seconds)", "x-sleet-signature: sha256=<hex>"],
        signature: "HMAC-SHA256 of the timestamp, a period, and the raw body, using the secret. Reject a timestamp older than five minutes, and compare the hex in constant time.",
        body: { id: "evt_…", type: "scan.recorded", created_at: "ISO-8601", data: {} },
        scan_recorded: ["code_id", "slug", "name", "outcome", "device", "os", "browser", "country", "region", "city", "route_key", "is_unique", "scan_id"],
      },
      test: "POST /api/v1/webhooks/:id/test sends one webhook.test delivery.",
      prefer: "Use scan.recorded for new visits. Do not poll /scans on a timer.",
    },
    endpoints: API_CATALOG,
  };
}

export type ApiIndex = ReturnType<typeof publicIndex>;
