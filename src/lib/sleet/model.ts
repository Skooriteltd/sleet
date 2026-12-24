import { previewPathPrefix } from "../preview-path-prefix.ts";
import { calendarDocument, allowedHttps, httpsUrl, SOCIAL_HOSTS, YOUTUBE_HOSTS } from "./claims.ts";
import { canonicalLinkType, gs1Path, normalizeGtin, qualifierOk } from "./gs1.ts";
import { fenceIssue } from "./geo.ts";
import type { MarketRule } from "./market.ts";
import { checkPassword, hashPassword, passwordNeedsUpgrade } from "./secret.ts";

export { checkPassword, hashPassword, passwordNeedsUpgrade };

export const KINDS = [
  "link",
  "video",
  "social",
  "place",
  "smart",
  "offer",
  "vcard",
  "event",
  "wifi",
  "text",
  "phone",
  "sms",
  "email",
  "gs1",
] as const;

export type Kind = (typeof KINDS)[number];

export const KIND_LABEL: Record<Kind, string> = {
  link: "Link",
  video: "YouTube",
  social: "Social",
  place: "Place",
  smart: "Smart link",
  offer: "Offer",
  gs1: "GS1 Digital Link",
  vcard: "Contact",
  wifi: "Wi-Fi",
  sms: "SMS",
  email: "Email",
  phone: "Phone",
  text: "Text",
  event: "Event",
};

export const KIND_DETAIL: Record<Kind, string> = {
  link: "A website or store. Track it when the print should outlive the page.",
  video: "A YouTube video. The printed path stays. The video can change.",
  social: "A Facebook or X profile. The printed path stays. The profile can change.",
  place: "A maps link to a place of business. Tracked visits are recorded, then sent on.",
  smart: "Separate addresses for iPhone, Android, and desktop, plus a fallback.",
  offer: "A coupon or voucher. The phone shows the code. The ink does not change when the code does.",
  gs1: "A GTIN on the pack. One symbol serves the product page, instructions, and a passport.",
  vcard: "A contact card: name, company, phone, email, and address.",
  wifi: "Network name, password, and security. The phone joins from the symbol.",
  sms: "A phone number and the message that should already be typed.",
  email: "An address, a subject, and a body that open as a draft.",
  phone: "One number. Scanning starts the call.",
  text: "A block of text and nothing else.",
  event: "A calendar entry with a title, a place, a start, and an end.",
};

export const KIND_GROUPS = [
  { id: "go", label: "Go somewhere", kinds: ["link", "video", "social", "place", "smart"] },
  { id: "hand", label: "Hand something over", kinds: ["offer", "vcard", "event", "wifi", "text"] },
  { id: "reach", label: "Reach someone", kinds: ["phone", "sms", "email"] },
  { id: "pack", label: "On a pack", kinds: ["gs1"] },
] as const satisfies readonly { id: string; label: string; kinds: readonly Kind[] }[];

export const MEDIUMS = [
  { id: "poster", label: "Poster" },
  { id: "packaging", label: "Packaging" },
  { id: "menu", label: "Menu" },
  { id: "badge", label: "Badge" },
  { id: "window", label: "Window" },
  { id: "billboard", label: "Billboard" },
  { id: "flyer", label: "Flyer" },
  { id: "table-tent", label: "Table tent" },
  { id: "event", label: "Event" },
  { id: "apparel", label: "Apparel" },
  { id: "other", label: "Other" },
] as const;

export type Medium = (typeof MEDIUMS)[number]["id"];

export const SCOPES = [
  { id: "codes:read", label: "Read codes", detail: "List and fetch symbols. No scan rows." },
  { id: "codes:write", label: "Write codes", detail: "Create, edit, pause, and delete. Includes read." },
  { id: "analytics:read", label: "Analytics summary", detail: "Totals, daily series, device mix. No individual scans." },
  {
    id: "analytics:detail",
    label: "Scan detail",
    detail: "Individual scan rows: time, device, city, country, outcome. Never an IP address.",
  },
  { id: "webhooks:write", label: "Webhooks", detail: "Register endpoints that receive scan events." },
] as const;

export type Scope = (typeof SCOPES)[number]["id"];

export const PALETTES = [
  { id: "ink", name: "Ink", fg: "#121714", bg: "#f3f4ef" },
  { id: "signal", name: "Signal", fg: "#0f6e56", bg: "#f3f4ef" },
  { id: "night", name: "Night", fg: "#f3f4ef", bg: "#121714" },
  { id: "copper", name: "Copper", fg: "#b4532a", bg: "#f3f4ef" },
  { id: "pine", name: "Pine", fg: "#f4faf7", bg: "#0f6e56" },
] as const;

export type ModuleStyle = "square" | "rounded" | "dot" | "diamond";
export type EyeStyle = "square" | "rounded" | "circle";
export type FrameStyle = "none" | "banner" | "plate";
export type LogoShape = "square" | "circle";

export type Design = {
  fg: string;
  bg: string;
  eye: string;
  ecc: "L" | "M" | "Q" | "H";
  margin: number;
  frame: FrameStyle;
  label: string;
  modules: ModuleStyle;
  eyes: EyeStyle;
  logo: string;
  logoShape: LogoShape;
};

export type CodePayload = {
  url: string;
  firstName: string;
  lastName: string;
  org: string;
  title: string;
  phone: string;
  email: string;
  address: string;
  ssid: string;
  wifiPassword: string;
  security: "WPA" | "WEP" | "nopass";
  hidden: boolean;
  message: string;
  subject: string;
  body: string;
  text: string;
  eventTitle: string;
  location: string;
  start: string;
  end: string;
  details: string;
  placeName: string;
  offerTitle: string;
  offerCode: string;
  offerNote: string;
};

export type Utm = { source: string; medium: string; campaign: string };

export type CodeStatus = "active" | "paused" | "archived" | "expired";
export type EffectiveStatus = CodeStatus | "scheduled";

export type CodeInput = {
  name: string;
  kind: Kind;
  tracked: boolean;
  slug: string;
  touchpointId: string | null;
  campaignId: string | null;
  payload: CodePayload;
  design: Design;
  iosUrl: string;
  androidUrl: string;
  desktopUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  expiresAt: string | null;
  activeFrom: string | null;
  scanLimit: number | null;
  expiredMessage: string;
  tags: string;
  passwordAction: "keep" | "set" | "clear";
  password: string;
  gtin: string;
  gs1Lot: string;
  gs1Serial: string;
  routes: MarketRule[];
  fenceLat: number | null;
  fenceLng: number | null;
  fenceRadiusM: number | null;
  nextUrl?: string;
  switchAt?: string | null;
};

export type CodeRow = {
  id: string;
  name: string;
  slug: string;
  kind: Kind;
  tracked: boolean;
  status: CodeStatus;
  effective: EffectiveStatus;
  destination: string;
  payload: CodePayload;
  design: Design;
  iosUrl: string;
  androidUrl: string;
  desktopUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  hasPassword: boolean;
  expiresAt: string | null;
  activeFrom: string | null;
  scanLimit: number | null;
  expiredMessage: string;
  fenceLat: number | null;
  fenceLng: number | null;
  fenceRadiusM: number | null;
  tags: string;
  scanCount: number;
  uniqueCount: number;
  touchpointId: string | null;
  touchpointName: string | null;
  campaignId: string | null;
  campaignName: string | null;
  campaignMessage: string;
  blockedByCampaign: boolean;
  campaignFenceLat: number | null;
  campaignFenceLng: number | null;
  campaignFenceRadiusM: number | null;
  gtin: string;
  gs1Lot: string;
  gs1Serial: string;
  routes: MarketRule[];
  nextUrl: string;
  switchAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const API_CATALOG = [
  { method: "GET", path: "/api/v1", scope: "public", summary: "API index and capability list." },
  { method: "GET", path: "/api/v1/me", scope: "any key", summary: "Workspace and the scopes on this key." },
  { method: "GET", path: "/api/v1/codes", scope: "codes:read", summary: "List symbols. Optional segment=live|watch|archived. counts cover the search, not one page." },
  { method: "POST", path: "/api/v1/codes", scope: "codes:write", summary: "Create a symbol." },
  { method: "POST", path: "/api/v1/codes/bulk", scope: "codes:write", summary: "Create up to 25 tracked links." },
  { method: "GET", path: "/api/v1/codes/:id", scope: "codes:read", summary: "Fetch one symbol." },
  { method: "PATCH", path: "/api/v1/codes/:id", scope: "codes:write", summary: "Edit destination, rules, or status." },
  { method: "DELETE", path: "/api/v1/codes/:id", scope: "codes:write", summary: "Permanently delete a symbol and its scans." },
  { method: "GET", path: "/api/v1/codes/:id/image.svg", scope: "codes:read", summary: "SVG. 409 when a tracked file has no print host or a quiet zone under 4 modules. A static file is the payload itself." },
  { method: "GET", path: "/api/v1/codes/:id/image.png", scope: "codes:read", summary: "PNG. 409 when a tracked file has no print host or a quiet zone under 4 modules. A static file is the payload itself." },
  { method: "GET", path: "/api/v1/codes/:id/image.pdf", scope: "codes:read", summary: "One-page vector PDF. 409 when a tracked file has no print host or a quiet zone under 4 modules. A static file is the payload itself." },
  { method: "GET", path: "/api/v1/codes/:id/analytics", scope: "analytics:read", summary: "Windowed scans, uniques, series, devices, countries, routes, and closed outcomes for one symbol." },
  { method: "GET", path: "/api/v1/codes/:id/scans", scope: "analytics:detail", summary: "Individual scan rows." },
  { method: "GET", path: "/api/v1/analytics", scope: "analytics:read", summary: "Workspace totals, series, devices, and countries for the requested window. scans_7d stays a fixed week." },
  { method: "GET", path: "/api/v1/campaigns", scope: "codes:read", summary: "List campaigns and their totals." },
  { method: "POST", path: "/api/v1/campaigns", scope: "codes:write", summary: "Create a campaign." },
  { method: "GET", path: "/api/v1/campaigns/:id", scope: "codes:read", summary: "One campaign, its totals, and its symbols." },
  { method: "GET", path: "/api/v1/campaigns/:id/analytics", scope: "analytics:read", summary: "The same windowed report as a symbol, totaled across the campaign, plus each member." },
  { method: "PATCH", path: "/api/v1/campaigns/:id", scope: "codes:write", summary: "Edit a campaign or set status to active or paused." },
  { method: "DELETE", path: "/api/v1/campaigns/:id", scope: "codes:write", summary: "Delete a campaign that has no symbols." },
  { method: "GET", path: "/api/v1/touchpoints", scope: "codes:read", summary: "List offline touchpoints." },
  { method: "POST", path: "/api/v1/touchpoints", scope: "codes:write", summary: "Create a touchpoint." },
  { method: "POST", path: "/api/v1/touchpoints/:id/drops", scope: "codes:write", summary: "Log a physical drop." },
  { method: "POST", path: "/api/v1/scans/:id/outcome", scope: "scan token or analytics:detail", summary: "Close a scan as review, signup, or add_to_cart." },
  { method: "POST", path: "/api/v1/webhooks", scope: "webhooks:write", summary: "Create a webhook. Events are scan.recorded, scan.converted, and code.expired. The secret is returned once." },
  { method: "GET", path: "/api/v1/webhooks", scope: "webhooks:write", summary: "List endpoints. The signing secret is truncated." },
  { method: "POST", path: "/api/v1/webhooks/:id/test", scope: "webhooks:write", summary: "Send one webhook.test delivery." },
  { method: "DELETE", path: "/api/v1/webhooks/:id", scope: "webhooks:write", summary: "Remove an endpoint." },
] as const;

export function emptyPayload(): CodePayload {
  return {
    url: "",
    firstName: "",
    lastName: "",
    org: "",
    title: "",
    phone: "",
    email: "",
    address: "",
    ssid: "",
    wifiPassword: "",
    security: "WPA",
    hidden: false,
    message: "",
    subject: "",
    body: "",
    text: "",
    eventTitle: "",
    location: "",
    start: "",
    end: "",
    details: "",
    placeName: "",
    offerTitle: "",
    offerCode: "",
    offerNote: "",
  };
}

export function defaultDesign(): Design {
  return {
    fg: "#121714",
    bg: "#f3f4ef",
    eye: "#121714",
    ecc: "M",
    margin: 4,
    frame: "banner",
    label: "SCAN",
    modules: "square",
    eyes: "square",
    logo: "",
    logoShape: "square",
  };
}

export function mustTrack(kind: Kind): boolean {
  return kind === "smart" || kind === "gs1" || kind === "video" || kind === "social";
}

export function defaultTracked(kind: Kind): boolean {
  return mustTrack(kind) || kind === "link" || kind === "place" || kind === "offer";
}

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

export function unbiasedIndex(byte: number, alphabetLength: number): number | null {
  if (!Number.isInteger(alphabetLength) || alphabetLength < 2 || alphabetLength > 256) return null;
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) return null;
  const limit = 256 - (256 % alphabetLength);
  if (byte >= limit) return null;
  return byte % alphabetLength;
}

export function randomFrom(alphabet: string, length: number): string {
  let out = "";
  while (out.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    for (const byte of bytes) {
      const index = unbiasedIndex(byte, alphabet.length);
      if (index == null) continue;
      out += alphabet[index];
      if (out.length === length) break;
    }
  }
  return out;
}

export function randomSlug(len = 7): string {
  return randomFrom(ALPHABET, len);
}

export function newId(prefix: string): string {
  return `${prefix}_${randomFrom("abcdefghijklmnopqrstuvwxyz0123456789", 10)}`;
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i += 1) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

export function isKind(value: string): value is Kind {
  return (KINDS as readonly string[]).includes(value);
}

export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

export function slugOk(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,40}$/.test(value);
}

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Modules must be darker than the ground, at a 4.5:1 contrast ratio. */
export function colorsContrast(fg: string, bg: string): boolean {
  if (!/^#[0-9a-fA-F]{6}$/.test(fg) || !/^#[0-9a-fA-F]{6}$/.test(bg)) return false;
  const dark = relativeLuminance(fg);
  const light = relativeLuminance(bg);
  if (dark >= light) return false;
  return (light + 0.05) / (dark + 0.05) >= 4.5;
}

const LOGO = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

export function sanitizeDesign(input: Partial<Design> | null | undefined): Design {
  const base = defaultDesign();
  const fg = typeof input?.fg === "string" && /^#[0-9a-fA-F]{6}$/.test(input.fg) ? input.fg : base.fg;
  const bg = typeof input?.bg === "string" && /^#[0-9a-fA-F]{6}$/.test(input.bg) ? input.bg : base.bg;
  const eye = typeof input?.eye === "string" && /^#[0-9a-fA-F]{6}$/.test(input.eye) ? input.eye : fg;
  const ecc = input?.ecc === "L" || input?.ecc === "M" || input?.ecc === "Q" || input?.ecc === "H" ? input.ecc : "M";
  const margin = typeof input?.margin === "number" && input.margin >= 0 && input.margin <= 4 ? Math.round(input.margin) : 4;
  const legacy = input?.frame as string | undefined;
  const frame: FrameStyle = legacy === "none" ? "none" : legacy === "plate" ? "plate" : "banner";
  const label = typeof input?.label === "string" ? input.label.replace(/\s+/g, " ").trim().slice(0, 24) : "SCAN";
  const modules: ModuleStyle =
    input?.modules === "rounded" || input?.modules === "dot" || input?.modules === "diamond" ? input.modules : "square";
  const eyes: EyeStyle = input?.eyes === "rounded" || input?.eyes === "circle" ? input.eyes : "square";
  const logo = typeof input?.logo === "string" && input.logo.length <= 120_000 && LOGO.test(input.logo) ? input.logo : "";
  const logoShape: LogoShape = input?.logoShape === "circle" ? "circle" : "square";
  return {
    fg,
    bg,
    eye,
    ecc: logo ? "H" : ecc,
    margin,
    frame,
    label: label || "SCAN",
    modules,
    eyes,
    logo,
    logoShape,
  };
}

export function normalizePayload(raw: unknown): CodePayload {
  const base = emptyPayload();
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  const str = (k: keyof CodePayload) => (typeof o[k] === "string" ? (o[k] as string).slice(0, 2000) : base[k]);
  return {
    url: String(str("url")),
    firstName: String(str("firstName")),
    lastName: String(str("lastName")),
    org: String(str("org")),
    title: String(str("title")),
    phone: String(str("phone")),
    email: String(str("email")),
    address: String(str("address")),
    ssid: String(str("ssid")),
    wifiPassword: String(str("wifiPassword")),
    security: o.security === "WEP" || o.security === "nopass" || o.security === "WPA" ? o.security : "WPA",
    hidden: Boolean(o.hidden),
    message: String(str("message")),
    subject: String(str("subject")),
    body: String(str("body")),
    text: String(str("text")),
    eventTitle: String(str("eventTitle")),
    location: String(str("location")),
    start: String(str("start")),
    end: String(str("end")),
    details: String(str("details")),
    placeName: String(str("placeName")),
    offerTitle: String(str("offerTitle")),
    offerCode: String(str("offerCode")),
    offerNote: String(str("offerNote")),
  };
}

export function withUtm(url: string, utm: Utm): string {
  if (!isHttpUrl(url)) return url;
  const u = new URL(url);
  if (utm.source && !u.searchParams.has("utm_source")) u.searchParams.set("utm_source", utm.source);
  if (utm.medium && !u.searchParams.has("utm_medium")) u.searchParams.set("utm_medium", utm.medium);
  if (utm.campaign && !u.searchParams.has("utm_campaign")) u.searchParams.set("utm_campaign", utm.campaign);
  return u.toString();
}

function wifiEsc(value: string): string {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

function fold(value: string): string {
  return value.replace(/[\r\n]+/g, " ").trim();
}

export function nativeContent(kind: Kind, payload: CodePayload, utm: Utm): string {
  if (kind === "link" || kind === "smart" || kind === "place" || kind === "video" || kind === "social") {
    return withUtm(payload.url.trim(), utm);
  }
  if (kind === "offer") return payload.url.trim() && httpsUrl(payload.url.trim()) ? withUtm(payload.url.trim(), utm) : payload.offerCode;
  if (kind === "phone") return `tel:${payload.phone.trim()}`;
  if (kind === "sms") {
    const body = payload.message ? `?body=${encodeURIComponent(payload.message)}` : "";
    return `sms:${payload.phone.trim()}${body}`;
  }
  if (kind === "email") {
    const q = new URLSearchParams();
    if (payload.subject) q.set("subject", payload.subject);
    if (payload.body) q.set("body", payload.body);
    const qs = q.toString();
    return `mailto:${payload.email.trim()}${qs ? `?${qs}` : ""}`;
  }
  if (kind === "text") return payload.text;
  if (kind === "wifi") {
    const sec = payload.security === "nopass" ? "nopass" : payload.security;
    return `WIFI:T:${sec};S:${wifiEsc(payload.ssid)};P:${wifiEsc(payload.wifiPassword)};H:${payload.hidden ? "true" : "false"};;`;
  }
  if (kind === "vcard") {
    const name = `${fold(payload.lastName)};${fold(payload.firstName)}`;
    return [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `N:${name};;;`,
      `FN:${fold(`${payload.firstName} ${payload.lastName}`)}`,
      payload.org ? `ORG:${fold(payload.org)}` : "",
      payload.title ? `TITLE:${fold(payload.title)}` : "",
      payload.phone ? `TEL:${fold(payload.phone)}` : "",
      payload.email ? `EMAIL:${fold(payload.email)}` : "",
      payload.url ? `URL:${fold(payload.url)}` : "",
      payload.address ? `ADR:;;${fold(payload.address)};;;;` : "",
      "END:VCARD",
    ]
      .filter(Boolean)
      .join("\r\n");
  }
  if (kind === "event") {
    return calendarDocument({
      title: payload.eventTitle,
      location: payload.location,
      details: payload.details,
      start: payload.start,
      end: payload.end,
    });
  }
  return payload.text;
}

export function destinationLabel(kind: Kind, payload: CodePayload, gtin = ""): string {
  if (kind === "gs1") return gtin ? `01/${gtin}` : "GS1";
  if (kind === "link" || kind === "smart" || kind === "video" || kind === "social") return payload.url.trim();
  if (kind === "place") return payload.placeName.trim() || payload.url.trim() || "Place";
  if (kind === "offer") return payload.offerCode.trim() || payload.offerTitle.trim() || "Offer";
  if (kind === "vcard") return fold(`${payload.firstName} ${payload.lastName}`) || payload.org || "Contact";
  if (kind === "wifi") return payload.ssid.trim() || "Wi-Fi";
  if (kind === "sms" || kind === "phone") return payload.phone.trim();
  if (kind === "email") return payload.email.trim();
  if (kind === "text") return payload.text.trim().slice(0, 80);
  return payload.eventTitle.trim() || "Event";
}

/** Path encoded in a tracked symbol. GS1 prints the GTIN, everything else a slug. */
export function symbolPath(code: { kind: Kind; slug: string; gtin?: string; gs1Lot?: string; gs1Serial?: string }): string {
  if (code.kind === "gs1") {
    const gtin = normalizeGtin(code.gtin ?? "");
    if (gtin) return gs1Path(gtin, (code.gs1Lot ?? "").trim(), (code.gs1Serial ?? "").trim());
  }
  return `/r/${code.slug}`;
}

export function closeSnippet(origin: string, kind: "review" | "signup" | "add_to_cart"): string {
  const base = origin.replace(/\/$/, "");
  return [
    `const token = new URLSearchParams(location.search).get("sleet_scan");`,
    `if (token) {`,
    `  const [id, sig] = token.split(".");`,
    `  void fetch(${JSON.stringify(`${base}/api/v1/scans/`)} + id + "/outcome", {`,
    `    method: "POST",`,
    `    headers: { "content-type": "application/json" },`,
    `    body: JSON.stringify({ kind: ${JSON.stringify(kind)}, token: sig }),`,
    `  });`,
    `}`,
  ].join("\n");
}

export function validateInput(input: CodeInput, mode: "create" | "update"): string | null {
  if (!input.name.trim()) return "Name the symbol.";
  if (input.name.trim().length > 80) return "Name must be 80 characters or fewer.";
  if (!isKind(input.kind)) return "Unknown symbol type.";
  if (input.kind === "smart" && !input.tracked) return "Smart links have to stay tracked — routing happens at scan time.";
  if (input.kind === "gs1" && !input.tracked) return "A GS1 Digital Link has to stay tracked — the pack cannot be reprinted for every page.";
  if ((input.kind === "video" || input.kind === "social") && !input.tracked) {
    return "This type stays tracked so the printed path can outlive the page.";
  }
  if (input.slug && !slugOk(input.slug)) return "Slugs use lowercase letters, numbers, and hyphens.";
  if (input.kind === "link" || input.kind === "smart") {
    const hasDevice = Boolean(input.iosUrl || input.androidUrl || input.desktopUrl);
    if (input.kind === "link" && !isHttpUrl(input.payload.url.trim())) return "Enter a full http(s) destination.";
    if (input.kind === "smart" && !isHttpUrl(input.payload.url.trim()) && !hasDevice) {
      return "Add a fallback URL or at least one device URL.";
    }
    for (const url of [input.iosUrl, input.androidUrl, input.desktopUrl]) {
      if (url && !isHttpUrl(url)) return "Device URLs must be http(s).";
    }
  }
  if (input.kind === "video" && !allowedHttps(input.payload.url, YOUTUBE_HOSTS)) {
    return "Use an https YouTube link.";
  }
  if (input.kind === "social" && !allowedHttps(input.payload.url, SOCIAL_HOSTS)) {
    return "Use an https Facebook or X link.";
  }
  if (input.kind === "place") {
    if (!input.payload.placeName.trim()) return "Name the place.";
    if (!httpsUrl(input.payload.url)) return "The maps link has to be https.";
  }
  if (input.kind === "offer") {
    if (!input.payload.offerTitle.trim()) return "Name the offer.";
    if (!input.payload.offerCode.trim()) return "Add the coupon or voucher.";
    if (input.payload.url.trim() && !httpsUrl(input.payload.url)) return "The offer page has to be https.";
  }
  const routes = input.routes ?? [];
  if (input.kind === "gs1") {
    if (!normalizeGtin(input.gtin ?? "")) return "Enter a GTIN with a valid check digit.";
    if (input.gs1Lot && !qualifierOk(input.gs1Lot)) return "A lot is 1–20 characters, without spaces or slashes.";
    if (input.gs1Serial && !qualifierOk(input.gs1Serial)) return "A serial is 1–20 characters, without spaces or slashes.";
    const pip = routes.some((rule) => canonicalLinkType(rule.linkType) === "gs1:pip" && isHttpUrl(rule.url));
    if (!pip) return "Add a product page for this GTIN.";
  }
  for (const rule of routes) {
    if (rule.url && !isHttpUrl(rule.url)) return "Market links must be http(s).";
    if (rule.lang && !/^[a-z]{2}$/i.test(rule.lang)) return "Language is a two-letter code.";
    if (rule.region && !/^[a-z]{2}$/i.test(rule.region)) return "Country is a two-letter code.";
    if (input.kind === "gs1" && rule.url && !canonicalLinkType(rule.linkType)) {
      return "Each GS1 link needs a type: product page, instructions, certification, or passport.";
    }
  }
  if (input.kind === "wifi" && !input.payload.ssid.trim()) return "Wi-Fi needs a network name.";
  if ((input.kind === "sms" || input.kind === "phone") && !input.payload.phone.trim()) return "Add a phone number.";
  if (input.kind === "email" && !input.payload.email.includes("@")) return "Add an email address.";
  if (input.kind === "text" && !input.payload.text.trim()) return "Add the text this symbol should reveal.";
  if (input.kind === "vcard" && !input.payload.firstName.trim() && !input.payload.lastName.trim() && !input.payload.org.trim()) {
    return "A contact needs a name or organization.";
  }
  if (input.kind === "event" && !input.payload.eventTitle.trim()) return "Name the event.";
  if (input.expiresAt && Number.isNaN(new Date(input.expiresAt).getTime())) return "Expiry is not a valid date.";
  if (input.activeFrom && Number.isNaN(new Date(input.activeFrom).getTime())) return "Start is not a valid date.";
  if (input.scanLimit != null && (!Number.isFinite(input.scanLimit) || input.scanLimit < 1 || input.scanLimit > 10_000_000)) {
    return "Scan cap must be a positive number.";
  }
  const fence = fenceIssue(input.fenceLat, input.fenceLng, input.fenceRadiusM, input.tracked || input.kind === "smart" || input.kind === "gs1");
  if (fence) return fence;
  if (input.passwordAction === "set" && input.password.trim().length < 8) return "Password must be at least 8 characters.";
  if (mode === "create" && input.passwordAction === "keep") {
    /* fine */
  }
  if (!input.tracked && input.passwordAction === "set") return "A password only works on a tracked short link.";
  if (!colorsContrast(input.design.fg, input.design.bg) || !colorsContrast(input.design.eye, input.design.bg)) {
    return "Foreground and background are too close to print.";
  }
  const next = switchIssue(input);
  if (next) return next;
  return null;
}

const SWITCH_KINDS = new Set<string>(["link", "smart", "place", "video", "social"]);

/** One future URL. Empty means no switch. */
export function switchIssue(input: { kind: string; tracked: boolean; nextUrl?: string; switchAt?: string | null }): string | null {
  const next = (input.nextUrl ?? "").trim();
  const at = input.switchAt ?? null;
  if (!next && !at) return null;
  if (!input.tracked || !SWITCH_KINDS.has(input.kind)) return "Only a tracked link, place, video, or social symbol can switch later.";
  if (input.kind === "video" && !allowedHttps(next, YOUTUBE_HOSTS)) return "The next video has to be a YouTube link.";
  if (input.kind === "social" && !allowedHttps(next, SOCIAL_HOSTS)) return "The next page has to be Facebook or X.";
  if (input.kind === "place" && !httpsUrl(next)) return "The next maps link has to be https.";
  if (!isHttpUrl(next)) return "The next destination has to be an http(s) link.";
  if (!at || Number.isNaN(new Date(at).getTime())) return "The switch needs a time.";
  return null;
}

/** A different URL is refused while one is still waiting. Clearing is allowed. */
export function switchBlocked(
  existing: { nextUrl: string; switchAt: string | null },
  next: { nextUrl: string; switchAt: string | null },
): string | null {
  if (!existing.nextUrl || !next.nextUrl) return null;
  if (next.nextUrl === existing.nextUrl && (next.switchAt ?? "") === (existing.switchAt ?? "")) return null;
  return "A switch is already waiting. Clear it before setting another.";
}

export function effectiveStatus(row: {
  status: CodeStatus;
  expiresAt: string | null;
  activeFrom: string | null;
  scanLimit: number | null;
  scanCount: number;
  capCount?: number;
  now?: number;
}): EffectiveStatus {
  if (row.status === "paused" || row.status === "archived" || row.status === "expired") return row.status;
  const now = row.now ?? Date.now();
  if (row.activeFrom && new Date(row.activeFrom).getTime() > now) return "scheduled";
  if (row.expiresAt && new Date(row.expiresAt).getTime() <= now) return "expired";
  const counted = row.capCount ?? row.scanCount;
  if (row.scanLimit != null && counted >= row.scanLimit) return "expired";
  return "active";
}

export function publicPath(path: string): string {
  if (typeof window === "undefined") return path;
  const prefix = previewPathPrefix(window.location.hostname, window.location.pathname) ?? "";
  const p = path.startsWith("/") ? path : `/${path}`;
  return `${window.location.origin}${prefix}${p}`;
}

export function hasScope(scopes: string[], need: Scope): boolean {
  if (scopes.includes(need)) return true;
  if (need === "codes:read" && scopes.includes("codes:write")) return true;
  if (need === "analytics:read" && scopes.includes("analytics:detail")) return true;
  return false;
}

export function parseScopes(value: string): Scope[] {
  const allowed = new Set(SCOPES.map((s) => s.id));
  return value
    .split(",")
    .map((s) => s.trim())
    .filter((s): s is Scope => allowed.has(s as Scope));
}

export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function escapeHtml(value: string): string {
  const amp = String.fromCharCode(38);
  return value
    .replaceAll(amp, `${amp}amp;`)
    .replaceAll("<", `${amp}lt;`)
    .replaceAll(">", `${amp}gt;`)
    .replaceAll('"', `${amp}quot;`);
}

export function parseUa(ua: string): { device: string; os: string; browser: string } {
  const u = ua || "";
  const device = /iPad|Tablet/i.test(u) ? "tablet" : /Mobi|Android|iPhone/i.test(u) ? "mobile" : u ? "desktop" : "unknown";
  let os = "Other";
  if (/Windows/i.test(u)) os = "Windows";
  else if (/Android/i.test(u)) os = "Android";
  else if (/iPhone|iPad|iOS/i.test(u)) os = "iOS";
  else if (/Mac OS/i.test(u)) os = "macOS";
  else if (/Linux/i.test(u)) os = "Linux";
  else if (!u) os = "unknown";
  let browser = "Other";
  if (/Edg\//i.test(u)) browser = "Edge";
  else if (/Chrome\//i.test(u)) browser = "Chrome";
  else if (/Safari/i.test(u) && !/Chrome/i.test(u)) browser = "Safari";
  else if (/Firefox/i.test(u)) browser = "Firefox";
  else if (!u) browser = "unknown";
  return { device, os, browser };
}

export function localeOf(header: string | null): string {
  if (!header) return "";
  return header.split(",")[0]?.trim().slice(0, 16) ?? "";
}

export function mediumLabel(id: string): string {
  return MEDIUMS.find((m) => m.id === id)?.label ?? "Other";
}
