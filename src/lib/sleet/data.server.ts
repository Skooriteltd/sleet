import { dbSource, getSql } from "@/lib/db";
import { inviteIssue, grantRole, type GrantRole, type StudioRole } from "./access";
import { asOpenCheck, asTxtCheck, challengeName, hostOk, hostVerdict, isHomepage, normalizeHost, txtMatches, type OpenCheck, type TxtCheck } from "./domain";
import { studioOpened, txtRecords } from "./domain.server";
import { PLATFORM_HOSTS } from "./hosts.ts";
import { platformAccess } from "./platform.server";
import { campaignIssue, inheritStatus, stateMessage, type CampaignInput, type CampaignStatus } from "./campaign";
import { scanStory } from "./brief";
import { cleanRouteKey, countryCode, countryName, fillHours, mergeRules, scanCsv, type CountryStat, type CsvScan } from "./report";
import { configuredRouteKeys } from "./rules";
import { daysWindow, eachDay, previousWindow, windowBounds, type ReportWindow } from "./window";
import { clampLimit, decodeCursor, encodeCursor, likeQuery } from "./page";
import { normalizeGtin } from "./gs1";
import { sanitizeRules } from "./market";
import { isScanKind } from "./scan-token";
import { isProductionRuntime, productionChecks, referrerPath, retentionDays, signingSecret, STUDIO_LIMITS, studioLimitMessage } from "./runtime";
import { openSecret, sealedSecret, sealSecret } from "./seal";
import { claimSuccessSlot } from "./slot";
import {
  colorsContrast,
  checkPassword,
  defaultDesign,
  destinationLabel,
  effectiveStatus,
  hashPassword,
  isKind,
  mediumLabel,
  newId,
  normalizePayload,
  parseScopes,
  randomFrom,
  randomSlug,
  sanitizeDesign,
  sha256,
  slugOk,
  switchBlocked,
  type CodeInput,
  type CodePayload,
  type CodeRow,
  type CodeStatus,
  type Design,
  type Kind,
  type Scope,
  validateInput,
} from "./model";

type Row = Record<string, unknown>;

function iso(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString();
  const s = String(value);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

function numOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = num(value, Number.NaN);
  return Number.isFinite(n) ? n : null;
}

function str(value: unknown): string {
  return value == null ? "" : String(value);
}

function asObj(value: unknown): unknown {
  if (value && typeof value === "object") return value;
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return {};
}

function readJson(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return [];
  }
}

function mapCode(row: Row): CodeRow {
  const kind = isKind(str(row.kind)) ? (str(row.kind) as Kind) : "link";
  const status = (["active", "paused", "archived", "expired"] as const).includes(str(row.status) as CodeStatus)
    ? (str(row.status) as CodeStatus)
    : "active";
  const payload = normalizePayload(asObj(row.payload));
  const design = sanitizeDesign(asObj(row.design) as Partial<Design>);
  const expiresAt = iso(row.expires_at);
  const activeFrom = iso(row.active_from);
  const scanLimit = numOrNull(row.scan_limit);
  const scanCount = num(row.scan_count);
  const capCount = row.success_count == null ? scanCount : num(row.success_count);
  const own = effectiveStatus({ status, expiresAt, activeFrom, scanLimit, scanCount, capCount });
  const campaignId = row.campaign_id ? str(row.campaign_id) : null;
  const clock = campaignId
    ? {
        status: (str(row.campaign_status) === "paused" ? "paused" : "active") as CampaignStatus,
        startsAt: iso(row.campaign_starts_at),
        expiresAt: iso(row.campaign_expires_at),
      }
    : null;
  const effective = inheritStatus(own, clock);
  return {
    id: str(row.id),
    name: str(row.name),
    slug: str(row.slug),
    kind,
    tracked: Boolean(row.tracked),
    status,
    effective,
    destination: str(row.destination),
    payload,
    design,
    iosUrl: str(row.ios_url),
    androidUrl: str(row.android_url),
    desktopUrl: str(row.desktop_url),
    utmSource: str(row.utm_source),
    utmMedium: str(row.utm_medium),
    utmCampaign: str(row.utm_campaign),
    hasPassword: str(row.password_hash).length > 0,
    expiresAt,
    activeFrom,
    scanLimit,
    expiredMessage: str(row.expired_message),
    fenceLat: row.fence_lat == null || row.fence_lat === "" ? null : Number(row.fence_lat),
    fenceLng: row.fence_lng == null || row.fence_lng === "" ? null : Number(row.fence_lng),
    fenceRadiusM: row.fence_radius_m == null || row.fence_radius_m === "" ? null : num(row.fence_radius_m),
    tags: str(row.tags),
    scanCount,
    uniqueCount: num(row.unique_count),
    touchpointId: row.touchpoint_id ? str(row.touchpoint_id) : null,
    touchpointName: row.touchpoint_name ? str(row.touchpoint_name) : null,
    campaignId,
    campaignName: campaignId && row.campaign_name ? str(row.campaign_name) : null,
    campaignMessage: campaignId && effective !== own
      ? stateMessage(effective, {
          paused: str(row.campaign_paused_message),
          scheduled: str(row.campaign_scheduled_message),
          expired: str(row.campaign_expired_message),
        })
      : "",
    blockedByCampaign: effective !== own,
    campaignFenceLat: campaignId ? numOrNull(row.campaign_fence_lat) : null,
    campaignFenceLng: campaignId ? numOrNull(row.campaign_fence_lng) : null,
    campaignFenceRadiusM: campaignId ? numOrNull(row.campaign_fence_radius_m) : null,
    gtin: str(row.gtin),
    gs1Lot: str(row.gs1_lot),
    gs1Serial: str(row.gs1_serial),
    routes: sanitizeRules(readJson(row.routes)),
    nextUrl: str(row.next_url),
    switchAt: iso(row.switch_at),
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
    updatedAt: iso(row.updated_at) ?? new Date().toISOString(),
  };
}

const CODE_SELECT = `
  select c.*, t.name as touchpoint_name,
    g.name as campaign_name, g.status as campaign_status,
    g.starts_at as campaign_starts_at, g.expires_at as campaign_expires_at,
    g.paused_message as campaign_paused_message,
    g.scheduled_message as campaign_scheduled_message,
    g.paused_message as campaign_paused_message,
    g.scheduled_message as campaign_scheduled_message,
    g.expired_message as campaign_expired_message,
    g.fence_lat as campaign_fence_lat, g.fence_lng as campaign_fence_lng, g.fence_radius_m as campaign_fence_radius_m
  from qr_codes c
  left join touchpoints t on t.id = c.touchpoint_id and t.user_id = c.user_id
  left join campaigns g on g.id = c.campaign_id and g.user_id = c.user_id
`;

async function ensureSettings(userId: string) {
  const sql = await getSql();
  await sql.query(
    `insert into studio_settings (user_id) values ($1) on conflict (user_id) do nothing`,
    [userId],
  );
}

export async function getSettings(ownerId: string, actorId = ownerId) {
  await ensureSettings(ownerId);
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select workspace_name, public_base, domain_host, domain_token, domain_status, domain_txt, domain_open, platform_host, digest, digest_daily, digest_weekday, brand from studio_settings where user_id = $1`,
    [ownerId],
  );
  const status = str(rows[0]?.domain_status);
  return {
    workspaceName: str(rows[0]?.workspace_name) || "Studio",
    publicBase: str(rows[0]?.public_base),
    domainHost: str(rows[0]?.domain_host),
    domainToken: str(rows[0]?.domain_token),
    domainStatus: status === "pending" || status === "verified" ? status : "none",
    domainTxt: asTxtCheck(str(rows[0]?.domain_txt)),
    domainOpen: asOpenCheck(str(rows[0]?.domain_open)),
    appHost: deploymentHost(),
    digest: str(rows[0]?.digest) === "weekly" ? "weekly" : "off",
    digestDaily: str(rows[0]?.digest_daily) === "on" ? "on" : "off",
    digestWeekday: weekdayOf(rows[0]?.digest_weekday),
    brand: storedBrand(rows[0]?.brand),
    ...(await platformChoice(actorId, str(rows[0]?.platform_host))),
  };
}

async function platformChoice(userId: string, stored: string) {
  const hosts = await listPlatformHosts();
  const name = normalizeHost(stored);
  const access = await platformAccess(userId);
  return {
    platformHost: hosts.includes(name) ? name : hosts[0]!,
    platformHosts: hosts,
    admin: access.admin,
    platformRole: access.role,
  };
}

export async function listPlatformHosts(): Promise<string[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`select host from platform_hosts order by created_at, host`);
  const hosts = rows.map((row) => normalizeHost(str(row.host))).filter(Boolean);
  return hosts.length ? hosts : [...PLATFORM_HOSTS];
}

export async function saveSettings(userId: string, input: { workspaceName: string; publicBase: string }) {
  const name = input.workspaceName.trim().slice(0, 60) || "Studio";
  let base = input.publicBase.trim().replace(/\/$/, "");
  if (base) {
    try {
      const u = new URL(base);
      if (u.protocol !== "http:" && u.protocol !== "https:") return { error: "Public host must be http(s)." };
      base = u.origin;
    } catch {
      return { error: "Public host must be a full origin, like https://studio.example." };
    }
  }
  await ensureSettings(userId);
  const sql = await getSql();
  await sql.query(`update studio_settings set workspace_name = $2, public_base = $3 where user_id = $1`, [
    userId,
    name,
    base,
  ]);
  return { workspaceName: name, publicBase: base };
}

export async function saveDigest(userId: string, input: { daily: boolean; weekly: boolean; weekday: number }) {
  await ensureSettings(userId);
  const sql = await getSql();
  const weekday = weekdayOf(input.weekday);
  await sql.query(`update studio_settings set digest_daily = $2, digest = $3, digest_weekday = $4 where user_id = $1`, [
    userId,
    input.daily ? "on" : "off",
    input.weekly ? "weekly" : "off",
    weekday,
  ]);
  return { digestDaily: input.daily ? "on" : "off", digest: input.weekly ? "weekly" : "off", digestWeekday: weekday };
}

function storedBrand(value: unknown): Design | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed) as unknown;
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || Object.keys(parsed).length === 0) return null;
  const design = sanitizeDesign(parsed as Partial<Design>);
  if (!colorsContrast(design.fg, design.bg) || !colorsContrast(design.eye, design.bg)) return null;
  return design;
}

function inkIsDefault(design: Design): boolean {
  const base = defaultDesign();
  return design.fg === base.fg && design.bg === base.bg && design.eye === base.eye
    && design.modules === base.modules && design.eyes === base.eyes
    && design.frame === base.frame && design.label === base.label && design.logo === "";
}

async function workspaceBrand(userId: string): Promise<Design | null> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`select brand from studio_settings where user_id = $1`, [userId]);
  return storedBrand(rows[0]?.brand);
}

async function withBrand(userId: string, input: CodeInput): Promise<CodeInput> {
  if (!inkIsDefault(input.design)) return input;
  const brand = await workspaceBrand(userId);
  if (!brand) return input;
  return { ...input, design: { ...brand, margin: input.design.margin } };
}

export async function saveBrand(userId: string, input: Partial<Design>) {
  const design = sanitizeDesign({ ...input, margin: 4 });
  if (!colorsContrast(design.fg, design.bg) || !colorsContrast(design.eye, design.bg)) {
    return { error: "Those colors are too close." };
  }
  await ensureSettings(userId);
  const sql = await getSql();
  await sql.query(`update studio_settings set brand = $2::jsonb where user_id = $1`, [userId, JSON.stringify(design)]);
  return { brand: design };
}

export async function applyBrand(userId: string) {
  const brand = await workspaceBrand(userId);
  if (!brand) return { error: "Set a brand first." };
  const patch = {
    fg: brand.fg,
    bg: brand.bg,
    eye: brand.eye,
    frame: brand.frame,
    label: brand.label,
    modules: brand.modules,
    eyes: brand.eyes,
    logo: brand.logo,
    logoShape: brand.logoShape,
    ecc: brand.ecc,
  };
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `update qr_codes set design = design || $2::jsonb, updated_at = now()
     where user_id = $1 and status <> 'archived'
     returning id`,
    [userId, JSON.stringify(patch)],
  );
  return { updated: rows.length };
}

function weekdayOf(value: unknown): number {
  const day = Number(value);
  return day >= 1 && day <= 7 ? day : 1;
}

export async function claimDaily(userId: string, day: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `update studio_settings set daily_sent_on = $2::date
     where user_id = $1 and digest_daily = 'on' and (daily_sent_on is null or daily_sent_on < $2::date)
     returning user_id`,
    [userId, day],
  );
  return rows.length > 0;
}

export async function releaseDaily(userId: string, day: string) {
  const sql = await getSql();
  await sql.query(`update studio_settings set daily_sent_on = null where user_id = $1 and daily_sent_on = $2::date`, [userId, day]);
}

export async function claimWeekly(userId: string, day: string, weekday: number): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `update studio_settings set digest_sent_on = $2::date
     where user_id = $1 and digest = 'weekly' and digest_weekday = $3
       and (digest_sent_on is null or digest_sent_on < $2::date)
     returning user_id`,
    [userId, day, weekday],
  );
  return rows.length > 0;
}

export async function releaseWeekly(userId: string, day: string) {
  const sql = await getSql();
  await sql.query(`update studio_settings set digest_sent_on = null where user_id = $1 and digest_sent_on = $2::date`, [userId, day]);
}

export async function dueDaily(day: string, limit = 20) {
  return dueMail(`s.digest_daily = 'on' and (s.daily_sent_on is null or s.daily_sent_on < $1::date)`, day, null, limit);
}

export async function dueWeekly(day: string, weekday: number, limit = 20) {
  return dueMail(`s.digest = 'weekly' and s.digest_weekday = $2 and (s.digest_sent_on is null or s.digest_sent_on < $1::date)`, day, weekday, limit);
}

async function dueMail(where: string, day: string, weekday: number | null, limit: number) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select s.user_id, s.workspace_name, u.email
     from studio_settings s
     join "user" u on u.id = s.user_id
     where u.email <> '' and ${where}
     order by s.user_id
     limit $${weekday == null ? 2 : 3}`,
    weekday == null ? [day, limit] : [day, weekday, limit],
  );
  return rows.map((row) => ({
    userId: str(row.user_id),
    email: str(row.email).trim().toLowerCase(),
    workspace: str(row.workspace_name) || "Studio",
  }));
}

function deploymentHost(): string {
  const raw = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/\.$/, "");
  if (!raw || raw === "localhost" || raw.startsWith("127.")) return "";
  return raw;
}

function domainToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `sleet=${[...bytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

export async function claimDomain(userId: string, hostInput: string) {
  const host = normalizeHost(hostInput);
  if (!hostOk(host)) return { error: "Use a public hostname, like go.brand.com. Not an IP, and not localhost." };
  if ((await listPlatformHosts()).includes(host)) return { error: "That name is provided by Sleet. Pick it as the Sleet hostname. A custom name is one you register." };
  await ensureSettings(userId);
  const sql = await getSql();
  const taken = await sql.query<Row>(
    `select user_id from studio_settings where domain_host = $1 and user_id <> $2 and domain_status <> 'none'`,
    [host, userId],
  );
  if (taken.length) return { error: "That host is already claimed." };
  const token = domainToken();
  await sql.query(
    `update studio_settings
     set domain_host = $2, domain_token = $3, domain_status = 'pending', domain_verified_at = null, domain_txt = '', domain_open = '', public_base = ''
     where user_id = $1`,
    [userId, host, token],
  );
  return { domainHost: host, domainToken: token, domainStatus: "pending" as const, challenge: challengeName(host) };
}

export async function verifyDomain(userId: string) {
  const settings = await getSettings(userId);
  if (!settings.domainHost || settings.domainStatus === "none") return { error: "Claim a host first." };
  if (!settings.domainToken) return { error: "Claim a host first." };
  let txt: TxtCheck = "missing";
  try {
    const records = await txtRecords(challengeName(settings.domainHost));
    txt = txtMatches(records, settings.domainToken) ? "match" : "mismatch";
  } catch {
    txt = "missing";
  }
  const open: OpenCheck = txt === "match" && (await studioOpened(settings.domainHost, settings.domainToken)) ? "open" : txt === "match" ? "closed" : "";
  const status = hostVerdict(txt, open);
  const origin = `https://${settings.domainHost}`;
  const sql = await getSql();
  await sql.query(
    `update studio_settings
     set domain_status = $2, domain_txt = $3, domain_open = $4,
         domain_verified_at = case when $2 = 'verified' then now() else null end,
         public_base = case when $2 = 'verified' then $5 else '' end
     where user_id = $1`,
    [userId, status, txt, open, origin],
  );
  if (status === "verified") return { domainHost: settings.domainHost, domainStatus: status, txt, open, publicBase: origin };
  if (txt === "missing") return { error: `No TXT record at ${challengeName(settings.domainHost)} yet.`, domainStatus: status, txt, open };
  if (txt === "mismatch") return { error: "The TXT record is there, but it does not match this workspace.", domainStatus: status, txt, open };
  return { error: "The record matches, but the name does not open this studio.", domainStatus: status, txt, open };
}

export async function clearDomain(userId: string) {
  await ensureSettings(userId);
  const sql = await getSql();
  await sql.query(
    `update studio_settings
     set domain_host = '', domain_token = '', domain_status = 'none', domain_verified_at = null, domain_txt = '', domain_open = '', public_base = ''
     where user_id = $1`,
    [userId],
  );
  return { domainStatus: "none" as const };
}

export async function choosePlatformHost(userId: string, hostInput: string) {
  await ensureSettings(userId);
  const host = normalizeHost(hostInput);
  const hosts = await listPlatformHosts();
  if (!hosts.includes(host)) return { error: "Pick a Sleet hostname from the list." };
  const sql = await getSql();
  await sql.query(`update studio_settings set platform_host = $2 where user_id = $1`, [userId, host]);
  return { platformHost: host };
}

async function assertAdmin(userId: string): Promise<string | null> {
  const access = await platformAccess(userId);
  if (!access.admin) return "Only a platform admin can change the hostname list.";
  return null;
}

export async function addPlatformHost(userId: string, hostInput: string) {
  const denied = await assertAdmin(userId);
  if (denied) return { error: denied };
  const host = normalizeHost(hostInput);
  if (!hostOk(host)) return { error: "Use a public hostname, like go.sleet.live." };
  const sql = await getSql();
  const claimed = await sql.query<Row>(
    `select user_id from studio_settings where domain_host = $1 and domain_status <> 'none'`,
    [host],
  );
  if (claimed.length) return { error: "A workspace has already claimed that hostname." };
  await sql.query(`insert into platform_hosts (host) values ($1) on conflict do nothing`, [host]);
  return { hosts: await listPlatformHosts() };
}

export async function removePlatformHost(userId: string, hostInput: string) {
  const denied = await assertAdmin(userId);
  if (denied) return { error: denied };
  const host = normalizeHost(hostInput);
  const hosts = await listPlatformHosts();
  if (!hosts.includes(host)) return { error: "That hostname is not on the list." };
  if (hosts.length < 2) return { error: "Keep at least one Sleet hostname." };
  const sql = await getSql();
  await sql.query(`delete from platform_hosts where host = $1`, [host]);
  return { hosts: await listPlatformHosts() };
}

export async function verifiedDomainOwner(host: string): Promise<string | null> {
  const name = normalizeHost(host);
  if (!name) return null;
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select user_id from studio_settings where domain_host = $1 and domain_status = 'verified'`,
    [name],
  );
  return rows[0] ? str(rows[0].user_id) : null;
}

export async function domainTokenForHost(host: string): Promise<string> {
  const name = normalizeHost(host);
  if (!name) return "";
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select domain_token from studio_settings where domain_host = $1 and domain_status <> 'none' and domain_token <> ''`,
    [name],
  );
  return str(rows[0]?.domain_token);
}

async function ownedTouchpoint(userId: string, id: string | null): Promise<string | null> {
  if (!id) return null;
  const sql = await getSql();
  const rows = await sql.query<Row>(`select id from touchpoints where id = $1 and user_id = $2`, [id, userId]);
  return rows.length ? id : null;
}

async function resolveCampaign(userId: string, id: string | null): Promise<{ id: string | null } | { error: string }> {
  if (!id) return { id: null };
  const sql = await getSql();
  const rows = await sql.query<Row>(`select id from campaigns where id = $1 and user_id = $2`, [id, userId]);
  if (!rows.length) return { error: "Campaign not found." };
  return { id };
}

function storedRoutes(kind: string, raw: unknown) {
  return sanitizeRules(raw)
    .map((rule) => (kind === "gs1" ? rule : { ...rule, linkType: "" }))
    .filter((rule) => kind !== "gs1" || rule.linkType);
}

function uniqueMessage(error: unknown): string | null {
  const msg = error instanceof Error ? error.message : String(error);
  if (!/unique|duplicate|23505/i.test(msg)) return null;
  if (/qr_codes_gs1/i.test(msg)) return "That GTIN, lot, and serial are already registered in this workspace.";
  return "That slug is already in use.";
}

const OWN_STATUS_SQL = `case
  when c.status in ('paused', 'archived', 'expired') then c.status
  when c.active_from is not null and c.active_from > now() then 'scheduled'
  when c.expires_at is not null and c.expires_at <= now() then 'expired'
  when c.scan_limit is not null and c.success_count >= c.scan_limit then 'expired'
  else 'active'
end`;

/** Same rules as effectiveStatus + inheritStatus, including a missing campaign row. */
const EFFECTIVE_STATUS_SQL = `case
  when (${OWN_STATUS_SQL}) in ('archived', 'expired') then (${OWN_STATUS_SQL})
  when nullif(c.campaign_id, '') is not null and (g.status = 'paused' or (${OWN_STATUS_SQL}) = 'paused') then 'paused'
  when nullif(c.campaign_id, '') is not null and g.starts_at is not null and g.starts_at > now() then 'scheduled'
  when nullif(c.campaign_id, '') is not null and g.expires_at is not null and g.expires_at <= now() then 'expired'
  else (${OWN_STATUS_SQL})
end`;

const CODE_SEARCH_SQL = `($Q = '' or c.name ilike $Q or c.slug ilike $Q or c.destination ilike $Q or c.tags ilike $Q)`;

export type CodeSegment = "live" | "watch" | "archived" | "all";

export type CodeCounts = { live: number; watch: number; archived: number; all: number };

function codeSegment(value: string | null | undefined): CodeSegment {
  return value === "live" || value === "watch" || value === "archived" ? value : "all";
}

const TAG_SQL = `($T = '' or exists (
  select 1 from unnest(string_to_array(c.tags, ',')) as tag
  where lower(trim(tag)) = lower($T)
))`;

export async function listCodes(
  userId: string,
  page: { limit?: number; cursor?: string | null; q?: string; segment?: string | null; kind?: string | null; tag?: string | null } = {},
): Promise<{ codes: CodeRow[]; nextCursor: string | null; counts: CodeCounts }> {
  const sql = await getSql();
  const limit = clampLimit(page.limit, 40);
  const cursor = decodeCursor(page.cursor);
  const q = likeQuery(page.q ?? "");
  const segment = codeSegment(page.segment);
  const kind = page.kind && isKind(page.kind) ? page.kind : "";
  const tag = (page.tag ?? "").trim().slice(0, 40);
  const search = CODE_SEARCH_SQL.replaceAll("$Q", "$4");
  const tagged = TAG_SQL.replaceAll("$T", "$8");
  const [rows, counts] = await Promise.all([
    sql.query<Row>(
      `${CODE_SELECT}
       where c.user_id = $1
         and ($2::timestamptz is null or (c.created_at, c.id) < ($2::timestamptz, $3))
         and ${search}
         and ($7 = '' or c.kind = $7)
         and ${tagged}
         and (
           $6 = 'all'
           or ($6 = 'archived' and c.status = 'archived')
           or ($6 = 'live' and (${EFFECTIVE_STATUS_SQL}) = 'active')
           or ($6 = 'watch' and (${EFFECTIVE_STATUS_SQL}) in ('paused', 'expired', 'scheduled'))
         )
       order by c.created_at desc, c.id desc
       limit $5`,
      [userId, cursor?.time ?? null, cursor?.id ?? "", q, limit + 1, segment, kind, tag],
    ),
    sql.query<Row>(
      `select
         count(*)::int as all_count,
         count(*) filter (where c.status = 'archived')::int as archived,
         count(*) filter (where (${EFFECTIVE_STATUS_SQL}) = 'active')::int as live,
         count(*) filter (where (${EFFECTIVE_STATUS_SQL}) in ('paused', 'expired', 'scheduled'))::int as watch
       from qr_codes c
       left join campaigns g on g.id = c.campaign_id and g.user_id = c.user_id
       where c.user_id = $1
         and ${CODE_SEARCH_SQL.replaceAll("$Q", "$2")}
         and ($3 = '' or c.kind = $3)
         and ${TAG_SQL.replaceAll("$T", "$4")}`,
      [userId, q, kind, tag],
    ),
  ]);
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  const tally = counts[0];
  return {
    codes: pageRows.map(mapCode),
    nextCursor: rows.length > limit && last ? encodeCursor(iso(last.created_at) ?? "", str(last.id)) : null,
    counts: {
      live: num(tally?.live),
      watch: num(tally?.watch),
      archived: num(tally?.archived),
      all: num(tally?.all_count),
    },
  };
}

export async function listTags(userId: string): Promise<{ tag: string; count: number }[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select lower(trim(tag)) as tag, count(*)::int as n
     from qr_codes c, unnest(string_to_array(c.tags, ',')) as tag
     where c.user_id = $1 and trim(tag) <> ''
     group by 1
     order by n desc, tag
     limit 40`,
    [userId],
  );
  return rows.map((row) => ({ tag: str(row.tag), count: num(row.n) })).filter((row) => row.tag);
}

export async function getCode(userId: string, id: string): Promise<CodeRow | null> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${CODE_SELECT} where c.user_id = $1 and c.id = $2`, [userId, id]);
  return rows[0] ? mapCode(rows[0]) : null;
}

export async function getCodeBySlug(slug: string): Promise<(CodeRow & { passwordHash: string; userId: string }) | null> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${CODE_SELECT} where c.slug = $1`, [slug]);
  if (!rows[0]) return null;
  return { ...mapCode(rows[0]), passwordHash: str(rows[0].password_hash), userId: str(rows[0].user_id) };
}

const SWITCH_KINDS = new Set(["link", "smart", "place", "video", "social"]);

/** When the switch time has passed, the next URL becomes current. The slug stays. */
export async function applyDueSwitch<T extends CodeRow & { passwordHash: string; userId: string }>(code: T): Promise<T> {
  if (!code.tracked || !code.nextUrl || !code.switchAt || !SWITCH_KINDS.has(code.kind)) return code;
  if (new Date(code.switchAt).getTime() > Date.now()) return code;
  const sql = await getSql();
  const payload = { ...code.payload, url: code.nextUrl };
  const rows = await sql.query<Row>(
    `update qr_codes set
       destination = $2,
       payload = jsonb_set(payload, '{url}', to_jsonb($3::text), true),
       next_url = '',
       switch_at = null,
       updated_at = now()
     where id = $1 and user_id = $4 and next_url <> '' and switch_at is not null and switch_at <= now()
     returning id`,
    [code.id, destinationLabel(code.kind, payload, code.gtin), code.nextUrl, code.userId],
  );
  if (!rows.length) return code;
  const fresh = await getCodeBySlug(code.slug);
  return (fresh as T | null) ?? code;
}

export async function getCodeByGs1(gtin: string, lot: string, serial: string, userId?: string | null) {
  const sql = await getSql();
  const owner = userId?.trim() ?? "";
  const rows = await sql.query<Row>(
    `${CODE_SELECT}
     where c.gtin = $1
       and (c.gs1_lot = $2 or c.gs1_lot = '')
       and (c.gs1_serial = $3 or c.gs1_serial = '')
       and ($4 = '' or c.user_id = $4)
     order by (c.gs1_lot = $2 and $2 <> '') desc, (c.gs1_serial = $3 and $3 <> '') desc, c.id asc
     limit 8`,
    [gtin, lot, serial, owner],
  );
  if (!rows[0]) return null;
  const best = gs1Rank(rows[0], lot, serial);
  const tied = rows.filter((row) => gs1Rank(row, lot, serial) === best);
  if (!owner && new Set(tied.map((row) => str(row.user_id))).size > 1) return null;
  const row = tied[0];
  return { ...mapCode(row), passwordHash: str(row.password_hash), userId: str(row.user_id) };
}

function gs1Rank(row: Row, lot: string, serial: string): number {
  return (lot !== "" && str(row.gs1_lot) === lot ? 2 : 0) + (serial !== "" && str(row.gs1_serial) === serial ? 1 : 0);
}

function plannedSwitch(input: CodeInput, tracked: boolean, existing?: { nextUrl: string; switchAt: string | null }) {
  if (input.nextUrl === undefined && existing) return { nextUrl: existing.nextUrl, switchAt: existing.switchAt };
  const nextUrl = (input.nextUrl ?? "").trim();
  if (!tracked || !nextUrl) return { nextUrl: "", switchAt: null as string | null };
  return { nextUrl, switchAt: input.switchAt ?? null };
}

async function insertCode(userId: string, input: CodeInput, slug: string, passwordHash: string, campaignId: string | null) {
  const sql = await getSql();
  const id = newId("code");
  const touch = await ownedTouchpoint(userId, input.touchpointId);
  const tracked = input.kind === "smart" || input.kind === "gs1" ? true : input.tracked;
  const gtin = input.kind === "gs1" ? normalizeGtin(input.gtin) : "";
  const rules = storedRoutes(input.kind, input.routes);
  const next = plannedSwitch(input, tracked);
  await sql.query(
    `insert into qr_codes (
      id, user_id, touchpoint_id, name, slug, kind, tracked, status, destination,
      payload, design, ios_url, android_url, desktop_url, utm_source, utm_medium, utm_campaign,
      password_hash, expires_at, active_from, scan_limit, expired_message, tags,
      gtin, gs1_lot, gs1_serial, routes, campaign_id, fence_lat, fence_lng, fence_radius_m,
      next_url, switch_at
    ) values (
      $1,$2,$3,$4,$5,$6,$7,'active',$8,
      $9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16,
      $17,$18,$19,$20,$21,$22,
      $23,$24,$25,$26::jsonb,$27,$28,$29,$30,
      $31,$32
    )`,
    [
      id,
      userId,
      touch,
      input.name.trim(),
      slug,
      input.kind,
      tracked,
      destinationLabel(input.kind, input.payload, gtin),
      JSON.stringify(input.payload),
      JSON.stringify(sanitizeDesign(input.design)),
      input.iosUrl.trim(),
      input.androidUrl.trim(),
      input.desktopUrl.trim(),
      input.utmSource.trim(),
      input.utmMedium.trim(),
      input.utmCampaign.trim(),
      tracked ? passwordHash : "",
      tracked ? input.expiresAt : null,
      tracked ? input.activeFrom : null,
      tracked ? input.scanLimit : null,
      input.expiredMessage.trim().slice(0, 240),
      input.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 8)
        .join(", "),
      gtin,
      input.kind === "gs1" ? input.gs1Lot.trim() : "",
      input.kind === "gs1" ? input.gs1Serial.trim() : "",
      JSON.stringify(rules),
      campaignId,
      tracked ? input.fenceLat : null,
      tracked ? input.fenceLng : null,
      tracked ? input.fenceRadiusM : null,
      next.nextUrl,
      next.switchAt,
    ],
  );
  return getCode(userId, id);
}

export async function createCodeForUser(userId: string, input: CodeInput): Promise<{ code: CodeRow } | { error: string }> {
  const problem = validateInput(input, "create");
  if (problem) return { error: problem };
  const draft = await withBrand(userId, input);
  const campaign = await resolveCampaign(userId, input.campaignId);
  if ("error" in campaign) return campaign;
  const custom = input.slug.trim().toLowerCase();
  if (custom && !slugOk(custom)) return { error: "Slugs use lowercase letters, numbers, and hyphens." };
  const held = await takeSlot(userId, "symbols");
  if (held) return { error: held };
  const giveUp = async (error: string) => {
    await releaseSlot(userId, "symbols");
    return { error };
  };
  let passwordHash = "";
  if (input.tracked && input.passwordAction === "set") passwordHash = await hashPassword(input.password.trim());
  if (custom) {
    try {
      const code = await insertCode(userId, draft, custom, passwordHash, campaign.id);
      if (!code) return giveUp("Could not save the symbol.");
      return { code };
    } catch (error) {
      const message = uniqueMessage(error);
      if (message) return giveUp(message);
      await releaseSlot(userId, "symbols");
      throw error;
    }
  }
  for (let i = 0; i < 5; i += 1) {
    try {
      const code = await insertCode(userId, draft, randomSlug(), passwordHash, campaign.id);
      if (!code) return giveUp("Could not save the symbol.");
      return { code };
    } catch (error) {
      const message = uniqueMessage(error);
      if (!message) {
        await releaseSlot(userId, "symbols");
        throw error;
      }
      if (message !== "That slug is already in use.") return giveUp(message);
    }
  }
  return giveUp("Could not allocate a slug. Try again.");
}

export async function updateCodeForUser(
  userId: string,
  id: string,
  input: CodeInput,
): Promise<{ code: CodeRow } | { error: string }> {
  const existing = await getCode(userId, id);
  if (!existing) return { error: "Symbol not found." };
  const problem = validateInput(input, "update");
  if (problem) return { error: problem };
  const campaign = await resolveCampaign(userId, input.campaignId);
  if ("error" in campaign) return campaign;
  const sql = await getSql();
  const full = await sql.query<Row>(`select password_hash, status from qr_codes where id = $1 and user_id = $2`, [
    id,
    userId,
  ]);
  let passwordHash = str(full[0]?.password_hash);
  const tracked = input.kind === "smart" || input.kind === "gs1" ? true : input.tracked;
  if (!tracked || input.passwordAction === "clear") passwordHash = "";
  else if (input.passwordAction === "set") passwordHash = await hashPassword(input.password.trim());
  const touch = await ownedTouchpoint(userId, input.touchpointId);
  let status = existing.status;
  if (status === "expired") status = "active";
  const gtin = input.kind === "gs1" ? normalizeGtin(input.gtin) : "";
  const rules = storedRoutes(input.kind, input.routes);
  const slug = input.slug.trim().toLowerCase() || existing.slug;
  if (!slugOk(slug)) return { error: "Slugs use lowercase letters, numbers, and hyphens." };
  const next = plannedSwitch(input, tracked, existing);
  const blocked = switchBlocked(existing, next);
  if (blocked) return { error: blocked };
  try {
    await sql.query(
      `update qr_codes set
        touchpoint_id = $3, name = $4, slug = $5, kind = $6, tracked = $7, status = $8, destination = $9,
        payload = $10::jsonb, design = $11::jsonb, ios_url = $12, android_url = $13, desktop_url = $14,
        utm_source = $15, utm_medium = $16, utm_campaign = $17, password_hash = $18,
        expires_at = $19, active_from = $20, scan_limit = $21, expired_message = $22, tags = $23,
        gtin = $24, gs1_lot = $25, gs1_serial = $26, routes = $27::jsonb, campaign_id = $28,
        fence_lat = $29, fence_lng = $30, fence_radius_m = $31,
        next_url = $32, switch_at = $33,
        updated_at = now()
      where id = $1 and user_id = $2`,
      [
        id,
        userId,
        touch,
        input.name.trim(),
        slug,
        input.kind,
        tracked,
        status,
        destinationLabel(input.kind, input.payload, gtin),
        JSON.stringify(input.payload),
        JSON.stringify(sanitizeDesign(input.design)),
        input.iosUrl.trim(),
        input.androidUrl.trim(),
        input.desktopUrl.trim(),
        input.utmSource.trim(),
        input.utmMedium.trim(),
        input.utmCampaign.trim(),
        passwordHash,
        tracked ? input.expiresAt : null,
        tracked ? input.activeFrom : null,
        tracked ? input.scanLimit : null,
        input.expiredMessage.trim().slice(0, 240),
        input.tags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 8)
          .join(", "),
        gtin,
        input.kind === "gs1" ? input.gs1Lot.trim() : "",
        input.kind === "gs1" ? input.gs1Serial.trim() : "",
        JSON.stringify(rules),
        campaign.id,
        tracked ? input.fenceLat : null,
        tracked ? input.fenceLng : null,
        tracked ? input.fenceRadiusM : null,
        next.nextUrl,
        next.switchAt,
      ],
    );
  } catch (error) {
    const message = uniqueMessage(error);
    if (message) return { error: message };
    throw error;
  }
  const code = await getCode(userId, id);
  if (!code) return { error: "Symbol not found." };
  return { code };
}

export async function setCodeStatus(userId: string, id: string, status: CodeStatus) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `update qr_codes set status = $3, updated_at = now() where id = $1 and user_id = $2 returning id`,
    [id, userId, status],
  );
  if (!rows.length) return { error: "Symbol not found." };
  const code = await getCode(userId, id);
  return code ? { code } : { error: "Symbol not found." };
}

export async function deleteCodeForUser(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(`delete from qr_codes where id = $1 and user_id = $2 returning id`, [id, userId]);
  if (rows.length > 0) {
    await sql.query(`delete from scan_days where code_id = $1 and user_id = $2`, [id, userId]);
    await sql.query(`delete from scan_seen where code_id = $1 and user_id = $2`, [id, userId]);
    await releaseSlot(userId, "symbols");
  }
  return rows.length > 0;
}

export type ScanRow = {
  id: string;
  scannedAt: string;
  device: string;
  os: string;
  browser: string;
  isUnique: boolean;
  outcome: string;
  referrer: string;
  locale: string;
  country: string;
  region: string;
  city: string;
  routeKey: string;
};

export type DayPoint = { day: string; scans: number; unique: number };

function storyScan(row: Row) {
  return {
    id: str(row.id),
    codeName: str(row.code_name),
    scannedAt: iso(row.scanned_at) ?? "",
    device: str(row.device),
    os: str(row.os),
    browser: str(row.browser),
    isUnique: Boolean(row.is_unique),
    outcome: str(row.outcome),
    city: str(row.city),
    region: str(row.region),
    country: str(row.country),
    routeKey: str(row.route_key),
  };
}

function mapScan(row: Row): ScanRow {
  return {
    id: str(row.id),
    scannedAt: iso(row.scanned_at) ?? new Date().toISOString(),
    device: str(row.device),
    os: str(row.os),
    browser: str(row.browser),
    isUnique: Boolean(row.is_unique),
    outcome: str(row.outcome),
    referrer: str(row.referrer),
    locale: str(row.locale),
    country: str(row.country),
    region: str(row.region),
    city: str(row.city),
    routeKey: str(row.route_key),
  };
}

export async function listScans(
  userId: string,
  codeId: string,
  page: { limit?: number; cursor?: string | null; start?: string | null; end?: string | null } = {},
): Promise<{ scans: ScanRow[]; nextCursor: string | null }> {
  const sql = await getSql();
  const limit = clampLimit(page.limit, 40);
  const cursor = decodeCursor(page.cursor);
  const rows = await sql.query<Row>(
    `select id, scanned_at, device, os, browser, is_unique, outcome, referrer, locale, country, region, city, route_key
     from scans
     where user_id = $1 and code_id = $2
       and ($3::timestamptz is null or (scanned_at, id) < ($3::timestamptz, $4))
       and ($6::timestamptz is null or scanned_at >= $6)
       and ($7::timestamptz is null or scanned_at < $7)
     order by scanned_at desc, id desc
     limit $5`,
    [userId, codeId, cursor?.time ?? null, cursor?.id ?? "", limit + 1, page.start ?? null, page.end ?? null],
  );
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  return {
    scans: pageRows.map(mapScan),
    nextCursor: rows.length > limit && last ? encodeCursor(iso(last.scanned_at) ?? "", str(last.id)) : null,
  };
}

function seriesFor(rows: Row[], span: ReportWindow): DayPoint[] {
  const map = new Map<string, DayPoint>();
  for (const row of rows) {
    const day = str(row.day).slice(0, 10);
    map.set(day, { day, scans: num(row.scans), unique: num(row.uniques) });
  }
  return eachDay(span.from, span.to).map((day) => map.get(day) ?? { day, scans: 0, unique: 0 });
}

async function scanRollup(userId: string, span: ReportWindow, scope: { codeId: string; campaignId: string }, configured: string[]) {
  const sql = await getSql();
  const { start, end } = windowBounds(span);
  const prev = windowBounds(previousWindow(span));
  const filter = `s.user_id = $1 and ($2 = '' or s.code_id = $2) and ($3 = '' or c.campaign_id = $3)`;
  const args = [userId, scope.codeId, scope.campaignId, start, end];
  const [series, distinct, outcomes, closed, devices, rules, countries, places, previous, hourRows] = await Promise.all([
    sql.query<Row>(
      `select to_char(d.day, 'YYYY-MM-DD') as day,
              sum(d.scans)::int as scans,
              coalesce(max(u.uniques), 0)::int as uniques
       from scan_days d
       join qr_codes c on c.id = d.code_id
       left join (
         select (s.scanned_at at time zone 'utc')::date as day,
                count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
         from scans s
         join qr_codes c2 on c2.id = s.code_id
         where s.user_id = $1 and ($2 = '' or s.code_id = $2) and ($3 = '' or c2.campaign_id = $3)
           and s.scanned_at >= $4 and s.scanned_at < $5
         group by 1
       ) u on u.day = d.day
       where d.user_id = $1 and ($2 = '' or d.code_id = $2) and ($3 = '' or c.campaign_id = $3)
         and d.day >= $4::date and d.day < $5::date
       group by 1 order by 1`,
      args,
    ),
    sql.query<Row>(
      `select count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques,
              count(*) filter (where s.city = '')::int as unplaced
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5`,
      args,
    ),
    sql.query<Row>(
      `select s.outcome, count(*)::int as count
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.outcome order by count desc`,
      args,
    ),
    sql.query<Row>(
      `select o.kind, count(*)::int as count
       from scan_outcomes o join scans s on s.id = o.scan_id join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5
       group by o.kind order by count desc`,
      args,
    ),
    sql.query<Row>(
      `select s.device, count(*)::int as count
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.device order by count desc`,
      args,
    ),
    sql.query<Row>(
      `select s.route_key as key, count(*)::int as scans, count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.outcome = 'redirect' and s.route_key <> '' and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.route_key`,
      args,
    ),
    sql.query<Row>(
      `select s.country, count(*)::int as scans, count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.country <> '' and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.country order by scans desc`,
      args,
    ),
    sql.query<Row>(
      `select s.city, s.region, s.country, count(*)::int as scans
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5 and (s.city <> '' or s.country <> '')
       group by s.city, s.region, s.country
       order by scans desc
       limit 12`,
      args,
    ),
    sql.query<Row>(
      `select coalesce(sum(d.scans), 0)::int as scans
       from scan_days d
       join qr_codes c on c.id = d.code_id
       where d.user_id = $1 and ($2 = '' or d.code_id = $2) and ($3 = '' or c.campaign_id = $3)
         and d.day >= $4::date and d.day < $5::date`,
      [userId, scope.codeId, scope.campaignId, prev.start, prev.end],
    ),
    sql.query<Row>(
      `select extract(hour from s.scanned_at at time zone 'utc')::int as hour, count(*)::int as scans
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5
       group by 1`,
      args,
    ),
  ]);
  const days = seriesFor(series, span);
  const closedRows = closed.map((row) => ({ kind: str(row.kind), count: num(row.count) }));
  return {
    window: span,
    series: days,
    outcomes: outcomes.map((row) => ({ outcome: str(row.outcome), count: num(row.count) })),
    closed: closedRows,
    devices: devices.map((row) => ({ device: str(row.device), count: num(row.count) })),
    rules: mergeRules(configured, rules.map((row) => ({ key: str(row.key), scans: num(row.scans), unique: num(row.uniques) }))),
    countries: countries.map((row) => ({ code: str(row.country), name: countryName(str(row.country)), scans: num(row.scans), unique: num(row.uniques) })),
    places: places.map((row) => ({
      city: str(row.city),
      region: str(row.region),
      country: str(row.country),
      name: [str(row.city), countryName(str(row.country))].filter(Boolean).join(", ") || str(row.country),
      scans: num(row.scans),
    })),
    unplaced: num(distinct[0]?.unplaced),
    hours: fillHours(hourRows.map((row) => ({ hour: num(row.hour), scans: num(row.scans) }))),
    totals: {
      scans: days.reduce((sum, row) => sum + row.scans, 0),
      unique: num(distinct[0]?.uniques),
      previous: num(previous[0]?.scans),
      closed: closedRows.reduce((sum, row) => sum + row.count, 0),
    },
  };
}

export async function codeStats(userId: string, codeId: string, span: ReportWindow = daysWindow(14)) {
  const code = await getCode(userId, codeId);
  const sql = await getSql();
  const [rollup, scans, drop] = await Promise.all([
    scanRollup(userId, span, { codeId, campaignId: "" }, code ? configuredRouteKeys(code) : []),
    listScans(userId, codeId, { limit: 40, start: windowBounds(span).start, end: windowBounds(span).end }),
    sql.query<Row>(
      `select coalesce(t.distributed_qty, 0)::int as distributed
       from qr_codes c left join touchpoints t on t.id = c.touchpoint_id
       where c.user_id = $1 and c.id = $2`,
      [userId, codeId],
    ),
  ]);
  return { ...rollup, distributed: num(drop[0]?.distributed), scans: scans.scans, scansCursor: scans.nextCursor };
}

export type CampaignMemberStat = {
  id: string;
  name: string;
  status: string;
  effective: string;
  scans: number;
  unique: number;
};

export async function campaignStats(userId: string, campaignId: string, span: ReportWindow = daysWindow(14)) {
  const current = await getCampaign(userId, campaignId);
  if (!current) return null;
  const { start, end } = windowBounds(span);
  const sql = await getSql();
  const [rollup, memberRows, drop, recentRows] = await Promise.all([
    scanRollup(
      userId,
      span,
      { codeId: "", campaignId },
      [...new Set(current.codes.flatMap((code) => configuredRouteKeys(code)))],
    ),
    sql.query<Row>(
      `select c.id, count(s.id)::int as scans, count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
       from qr_codes c
       left join scans s on s.code_id = c.id and s.scanned_at >= $3 and s.scanned_at < $4
       where c.user_id = $1 and c.campaign_id = $2
       group by c.id`,
      [userId, campaignId, start, end],
    ),
    sql.query<Row>(
      `select coalesce(sum(t.distributed_qty), 0)::int as distributed
       from touchpoints t
       where t.user_id = $1 and t.id in (
         select distinct touchpoint_id from qr_codes
         where user_id = $1 and campaign_id = $2 and touchpoint_id is not null
       )`,
      [userId, campaignId],
    ),
    sql.query<Row>(
      `select s.id, s.scanned_at, s.device, s.os, s.browser, s.is_unique, s.outcome,
              s.city, s.region, s.country, s.route_key, c.name as code_name
       from scans s join qr_codes c on c.id = s.code_id
       where s.user_id = $1 and c.campaign_id = $2 and s.scanned_at >= $3 and s.scanned_at < $4
       order by s.scanned_at desc
       limit 12`,
      [userId, campaignId, start, end],
    ),
  ]);
  const counts = new Map(memberRows.map((row) => [str(row.id), { scans: num(row.scans), unique: num(row.uniques) }]));
  const members: CampaignMemberStat[] = current.codes
    .map((code) => ({
      id: code.id,
      name: code.name,
      status: code.status,
      effective: code.effective,
      scans: counts.get(code.id)?.scans ?? 0,
      unique: counts.get(code.id)?.unique ?? 0,
    }))
    .sort((a, b) => b.scans - a.scans || a.name.localeCompare(b.name));
  return {
    ...rollup,
    distributed: num(drop[0]?.distributed),
    name: current.campaign.name,
    status: current.campaign.status,
    members,
    recent: recentRows.map(storyScan),
  };
}

function rollMedia(rows: Row[]) {
  const map = new Map<string, { medium: string; label: string; scans: number; unique: number; distributed: number }>();
  for (const row of rows) {
    const raw = str(row.medium) || "other";
    const label = mediumLabel(raw);
    const medium = label === "Other" ? "other" : raw;
    const current = map.get(medium) ?? { medium, label, scans: 0, unique: 0, distributed: 0 };
    current.scans += num(row.scans);
    current.unique += num(row.uniques);
    current.distributed += num(row.distributed);
    map.set(medium, current);
  }
  return [...map.values()]
    .map((row) => ({ ...row, yield: row.distributed > 0 ? row.unique / row.distributed : null }))
    .sort((a, b) => b.scans - a.scans || a.label.localeCompare(b.label));
}

export async function overview(userId: string, span: ReportWindow = daysWindow(14)) {
  const sql = await getSql();
  const bounds = windowBounds(span);
  const prev = windowBounds(previousWindow(span));
  const [counts, series, top, devices, expiring, yieldRow, recent, attention, placements, quiet, closedRows, before, countryRows, windowUnique, placeRows, hourRows, mediumRows] = await Promise.all([
    sql.query<Row>(
      `select
         (select count(*)::int from qr_codes where user_id = $1 and status = 'active') as active_codes,
         (select count(*)::int from qr_codes where user_id = $1) as total_codes,
         (select count(*)::int from qr_codes where user_id = $1 and status = 'paused') as paused_codes,
         (select count(*)::int from qr_codes where user_id = $1 and password_hash <> '') as gated_codes,
         (select count(*)::int from scans where user_id = $1 and scanned_at > now() - interval '7 days') as scans7,
         (select count(distinct fingerprint)::int from scans where user_id = $1 and fingerprint <> '' and scanned_at > now() - interval '7 days') as unique7`,
      [userId],
    ),
    sql.query<Row>(
      `select to_char(scanned_at at time zone 'utc', 'YYYY-MM-DD') as day,
              count(*)::int as scans,
              count(distinct fingerprint) filter (where fingerprint <> '')::int as uniques
       from scans
       where user_id = $1 and scanned_at >= $2 and scanned_at < $3
       group by 1 order by 1`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select id, name, slug, kind, gtin, gs1_lot, gs1_serial, scan_count, unique_count from qr_codes
       where user_id = $1 and status <> 'archived'
       order by scan_count desc limit 5`,
      [userId],
    ),
    sql.query<Row>(
      `select device, count(*)::int as count from scans
       where user_id = $1 and scanned_at >= $2 and scanned_at < $3
       group by device order by count desc`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select count(*)::int as count from qr_codes
       where user_id = $1 and status = 'active' and expires_at is not null
         and expires_at > now() and expires_at < now() + interval '7 days'`,
      [userId],
    ),
    sql.query<Row>(
      `select
         (select coalesce(sum(unique_count),0)::int from qr_codes where user_id = $1 and touchpoint_id is not null) as uniques,
         (select coalesce(sum(distributed_qty),0)::int from touchpoints where user_id = $1) as distributed`,
      [userId],
    ),
    sql.query<Row>(
      `select s.id, s.scanned_at, s.device, s.os, s.browser, s.outcome, s.is_unique,
              s.city, s.region, s.country, s.route_key,
              c.name as code_name, c.slug, c.kind, c.gtin, c.gs1_lot, c.gs1_serial
       from scans s join qr_codes c on c.id = s.code_id
       where s.user_id = $1 order by s.scanned_at desc limit 12`,
      [userId],
    ),
    sql.query<Row>(
      `select c.id, c.name, c.scan_count, c.expires_at, c.status, c.destination, c.kind, c.tracked, c.routes, t.status as touch_status
       from qr_codes c
       left join touchpoints t on t.id = c.touchpoint_id
       where c.user_id = $1 and c.status <> 'archived'
       order by c.updated_at desc limit 40`,
      [userId],
    ),
    sql.query<Row>(
      `select t.id, t.name, t.status, t.distributed_qty,
         coalesce(u.uniques, 0) as uniques
       from touchpoints t
       left join (
         select touchpoint_id, sum(unique_count)::int as uniques
         from qr_codes
         where user_id = $1 and touchpoint_id is not null
         group by touchpoint_id
       ) u on u.touchpoint_id = t.id
       where t.user_id = $1
       order by
         case when t.distributed_qty > 0 then 0 else 1 end,
         (coalesce(u.uniques, 0)::float / nullif(t.distributed_qty, 0)) desc nulls last
       limit 8`,
      [userId],
    ),
    sql.query<Row>(
      `select c.id, c.name
       from qr_codes c
       join touchpoints t on t.id = c.touchpoint_id and t.user_id = c.user_id
       where c.user_id = $1 and c.status = 'active' and t.status = 'in_market' and t.distributed_qty > 0
         and not exists (
           select 1 from scans s where s.code_id = c.id and s.scanned_at > now() - interval '14 days'
         )
       limit 8`,
      [userId],
    ),
    sql.query<Row>(
      `select kind, count(*)::int as n from scan_outcomes
       where user_id = $1 and created_at >= $2 and created_at < $3
       group by kind`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select count(*)::int as scans from scans where user_id = $1 and scanned_at >= $2 and scanned_at < $3`,
      [userId, prev.start, prev.end],
    ),
    sql.query<Row>(
      `select country, count(*)::int as scans, count(distinct fingerprint) filter (where fingerprint <> '')::int as uniques
       from scans where user_id = $1 and country <> '' and scanned_at >= $2 and scanned_at < $3
       group by country order by scans desc`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select count(distinct fingerprint) filter (where fingerprint <> '')::int as uniques,
              count(*) filter (where city = '')::int as unplaced
       from scans where user_id = $1 and scanned_at >= $2 and scanned_at < $3`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select city, region, country, count(*)::int as scans
       from scans
       where user_id = $1 and scanned_at >= $2 and scanned_at < $3 and (city <> '' or country <> '')
       group by city, region, country
       order by scans desc
       limit 12`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select extract(hour from scanned_at at time zone 'utc')::int as hour, count(*)::int as scans
       from scans where user_id = $1 and scanned_at >= $2 and scanned_at < $3
       group by 1`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select t.medium,
              count(s.id)::int as scans,
              count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques,
              (select coalesce(sum(t2.distributed_qty), 0)::int from touchpoints t2 where t2.user_id = $1 and t2.medium = t.medium) as distributed
       from touchpoints t
       join qr_codes c on c.touchpoint_id = t.id and c.user_id = t.user_id
       left join scans s on s.code_id = c.id and s.user_id = t.user_id and s.scanned_at >= $2 and s.scanned_at < $3
       where t.user_id = $1
       group by t.medium`,
      [userId, bounds.start, bounds.end],
    ),
  ]);
  const distributed = num(yieldRow[0]?.distributed);
  const uniques = num(yieldRow[0]?.uniques);
  const days = seriesFor(series, span);
  const notes: { id: string; name: string; reason: string }[] = [];
  const seen = new Set<string>();
  function note(id: string, name: string, reason: string) {
    if (notes.length >= 6 || seen.has(`${id}:${reason}`)) return;
    seen.add(`${id}:${reason}`);
    notes.push({ id, name, reason });
  }
  for (const row of quiet) note(str(row.id), str(row.name), "In market, no scan in 14 days");
  for (const row of attention) {
    const id = str(row.id);
    const name = str(row.name);
    if (str(row.touch_status) === "in_market" && num(row.scan_count) === 0) {
      note(id, name, "In market with zero scans");
    }
    if (Boolean(row.tracked) && (str(row.kind) === "link" || str(row.kind) === "smart") && str(row.status) === "active" && isHomepage(str(row.destination))) {
      note(id, name, "Destination is a homepage");
    }
    if (str(row.kind) === "gs1" && str(row.status) === "active") {
      const pip = sanitizeRules(readJson(row.routes)).find((rule) => rule.linkType === "gs1:pip" && !rule.lang && !rule.region);
      if (pip && isHomepage(pip.url)) note(id, name, "Product page is a homepage");
    }
    const exp = iso(row.expires_at);
    if (str(row.status) === "active" && exp && new Date(exp).getTime() - Date.now() < 7 * 86400000 && new Date(exp).getTime() > Date.now()) {
      note(id, name, "Expires within 7 days");
    }
  }
  return {
    activeCodes: num(counts[0]?.active_codes),
    totalCodes: num(counts[0]?.total_codes),
    pausedCodes: num(counts[0]?.paused_codes),
    gatedCodes: num(counts[0]?.gated_codes),
    scans7: num(counts[0]?.scans7),
    unique7: num(counts[0]?.unique7),
    scans: days.reduce((sum, row) => sum + row.scans, 0),
    unique: num(windowUnique[0]?.uniques),
    scansPrev: num(before[0]?.scans),
    window: span,
    countries: countryRows.map((row) => ({ code: str(row.country), name: countryName(str(row.country)), scans: num(row.scans), unique: num(row.uniques) }) satisfies CountryStat),
    places: placeRows.map((row) => ({
      city: str(row.city),
      region: str(row.region),
      country: str(row.country),
      name: [str(row.city), countryName(str(row.country))].filter(Boolean).join(", ") || str(row.country),
      scans: num(row.scans),
    })),
    unplaced: num(windowUnique[0]?.unplaced),
    hours: fillHours(hourRows.map((row) => ({ hour: num(row.hour), scans: num(row.scans) }))),
    media: rollMedia(mediumRows),
    expiringSoon: num(expiring[0]?.count),
    offlineYield: distributed > 0 ? uniques / distributed : null,
    distributed,
    series: days,
    top: top.map((r) => ({
      id: str(r.id),
      name: str(r.name),
      slug: str(r.slug),
      kind: str(r.kind),
      gtin: str(r.gtin),
      gs1Lot: str(r.gs1_lot),
      gs1Serial: str(r.gs1_serial),
      scans: num(r.scan_count),
      unique: num(r.unique_count),
    })),
    devices: devices.map((r) => ({ device: str(r.device), count: num(r.count) })),
    recent: recent.map((r) => ({
      id: str(r.id),
      scannedAt: iso(r.scanned_at) ?? "",
      device: str(r.device),
      os: str(r.os),
      browser: str(r.browser),
      outcome: str(r.outcome),
      isUnique: Boolean(r.is_unique),
      city: str(r.city),
      region: str(r.region),
      country: str(r.country),
      routeKey: str(r.route_key),
      codeName: str(r.code_name),
      slug: str(r.slug),
      kind: str(r.kind),
      gtin: str(r.gtin),
      gs1Lot: str(r.gs1_lot),
      gs1Serial: str(r.gs1_serial),
    })),
    attention: notes,
    closed: closedRows.map((row) => ({ kind: str(row.kind), count: num(row.n) })),
    placements: placements.map((row) => {
      const distributedQty = num(row.distributed_qty);
      const uniquesOn = num(row.uniques);
      return {
        id: str(row.id),
        name: str(row.name),
        status: str(row.status),
        distributed: distributedQty,
        uniques: uniquesOn,
        yield: distributedQty > 0 ? uniquesOn / distributedQty : null,
      };
    }),
  };
}

export type Touchpoint = {
  id: string;
  name: string;
  medium: string;
  mediumLabel: string;
  venue: string;
  city: string;
  status: string;
  printQty: number;
  distributedQty: number;
  notes: string;
  startsOn: string;
  endsOn: string;
  createdAt: string;
  codeCount: number;
  scanCount: number;
  uniqueCount: number;
};

function mapTouch(row: Row): Touchpoint {
  return {
    id: str(row.id),
    name: str(row.name),
    medium: str(row.medium),
    mediumLabel: mediumLabel(str(row.medium)),
    venue: str(row.venue),
    city: str(row.city),
    status: str(row.status),
    printQty: num(row.print_qty),
    distributedQty: num(row.distributed_qty),
    notes: str(row.notes),
    startsOn: str(row.starts_on),
    endsOn: str(row.ends_on),
    createdAt: iso(row.created_at) ?? "",
    codeCount: num(row.code_count),
    scanCount: num(row.scan_count),
    uniqueCount: num(row.unique_count),
  };
}

const TOUCH_SELECT = `
  select t.*,
    (select count(*)::int from qr_codes c where c.touchpoint_id = t.id and c.user_id = t.user_id) as code_count,
    (select coalesce(sum(scan_count),0)::int from qr_codes c where c.touchpoint_id = t.id and c.user_id = t.user_id) as scan_count,
    (select coalesce(sum(unique_count),0)::int from qr_codes c where c.touchpoint_id = t.id and c.user_id = t.user_id) as unique_count
  from touchpoints t
`;

export type TouchInput = {
  name: string;
  medium: string;
  venue: string;
  city: string;
  status: string;
  printQty: number;
  notes: string;
  startsOn: string;
  endsOn: string;
};

function cleanTouch(input: TouchInput): TouchInput | { error: string } {
  const name = input.name.trim();
  if (!name) return { error: "Name the touchpoint." };
  const medium = mediumLabel(input.medium) === "Other" && input.medium !== "other" ? "other" : input.medium || "other";
  const known = new Set(["poster", "packaging", "menu", "badge", "window", "billboard", "flyer", "table-tent", "event", "apparel", "other"]);
  const status = input.status === "in_market" || input.status === "retired" ? input.status : "draft";
  return {
    name: name.slice(0, 80),
    medium: known.has(medium) ? medium : "other",
    venue: input.venue.trim().slice(0, 120),
    city: input.city.trim().slice(0, 80),
    status,
    printQty: Math.max(0, Math.min(10_000_000, Math.round(num(input.printQty)))),
    notes: input.notes.trim().slice(0, 500),
    startsOn: input.startsOn.trim().slice(0, 10),
    endsOn: input.endsOn.trim().slice(0, 10),
  };
}

export async function listTouchpoints(userId: string): Promise<Touchpoint[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${TOUCH_SELECT} where t.user_id = $1 order by t.created_at desc`, [userId]);
  return rows.map(mapTouch);
}

export async function getTouchpoint(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${TOUCH_SELECT} where t.user_id = $1 and t.id = $2`, [userId, id]);
  if (!rows[0]) return null;
  const drops = await sql.query<Row>(
    `select id, qty, placed_on, note, created_at from drops where touchpoint_id = $1 and user_id = $2 order by created_at desc`,
    [id, userId],
  );
  const codes = await sql.query<Row>(`${CODE_SELECT} where c.user_id = $1 and c.touchpoint_id = $2 order by c.created_at desc`, [
    userId,
    id,
  ]);
  const outcomes = await sql.query<Row>(
    `select kind, count(*)::int as n from scan_outcomes where touchpoint_id = $1 and user_id = $2 group by kind`,
    [id, userId],
  );
  const byKind = outcomes.map((row) => ({ kind: str(row.kind), count: num(row.n) }));
  const closed = byKind.reduce((sum, row) => sum + row.count, 0);
  const mapped = codes.map(mapCode);
  const landed = await sql.query<Row>(
    `select s.route_key as key, count(*)::int as scans, count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
     from scans s join qr_codes c on c.id = s.code_id
     where c.user_id = $1 and c.touchpoint_id = $2 and s.outcome = 'redirect' and s.route_key <> ''
     group by s.route_key`,
    [userId, id],
  );
  return {
    touchpoint: mapTouch(rows[0]),
    drops: drops.map((d) => ({
      id: str(d.id),
      qty: num(d.qty),
      placedOn: str(d.placed_on),
      note: str(d.note),
      createdAt: iso(d.created_at) ?? "",
    })),
    codes: mapped,
    rules: mergeRules([...new Set(mapped.flatMap((code) => configuredRouteKeys(code)))], landed.map((row) => ({ key: str(row.key), scans: num(row.scans), unique: num(row.uniques) }))),
    outcomes: {
      closed,
      perThousand: rows[0] && num(rows[0].distributed_qty) > 0 ? Math.round((closed / num(rows[0].distributed_qty)) * 1000) : null,
      byKind,
    },
  };
}

export async function createTouchpoint(userId: string, input: TouchInput) {
  const clean = cleanTouch(input);
  if ("error" in clean) return clean;
  const held = await takeSlot(userId, "placements");
  if (held) return { error: held };
  const sql = await getSql();
  const id = newId("tp");
  await sql.query(
    `insert into touchpoints (id, user_id, name, medium, venue, city, status, print_qty, notes, starts_on, ends_on)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [id, userId, clean.name, clean.medium, clean.venue, clean.city, clean.status, clean.printQty, clean.notes, clean.startsOn, clean.endsOn],
  );
  const touchpoint = (await getTouchpoint(userId, id))?.touchpoint;
  return touchpoint ? { touchpoint } : { error: "Could not save the touchpoint." };
}

export async function updateTouchpoint(userId: string, id: string, input: TouchInput) {
  const clean = cleanTouch(input);
  if ("error" in clean) return clean;
  const sql = await getSql();
  const rows = await sql.query(
    `update touchpoints set name=$3, medium=$4, venue=$5, city=$6, status=$7, print_qty=$8, notes=$9, starts_on=$10, ends_on=$11
     where id=$1 and user_id=$2 returning id`,
    [id, userId, clean.name, clean.medium, clean.venue, clean.city, clean.status, clean.printQty, clean.notes, clean.startsOn, clean.endsOn],
  );
  if (!rows.length) return { error: "Touchpoint not found." };
  const touchpoint = (await getTouchpoint(userId, id))?.touchpoint;
  return touchpoint ? { touchpoint } : { error: "Touchpoint not found." };
}

export async function deleteTouchpoint(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query(`delete from touchpoints where id = $1 and user_id = $2 returning id`, [id, userId]);
  if (rows.length > 0) await releaseSlot(userId, "placements");
  return rows.length > 0;
}

export async function addDrop(userId: string, touchpointId: string, input: { qty: number; placedOn: string; note: string }) {
  const qty = Math.round(num(input.qty));
  if (qty < 1 || qty > 1_000_000) return { error: "Quantity must be at least 1." };
  const placedOn = input.placedOn.trim().slice(0, 10) || new Date().toISOString().slice(0, 10);
  const sql = await getSql();
  const owned = await sql.query(`select id, status from touchpoints where id = $1 and user_id = $2`, [touchpointId, userId]);
  if (!owned.length) return { error: "Touchpoint not found." };
  const id = newId("drop");
  await sql.query(
    `insert into drops (id, touchpoint_id, user_id, qty, placed_on, note) values ($1,$2,$3,$4,$5,$6)`,
    [id, touchpointId, userId, qty, placedOn, input.note.trim().slice(0, 240)],
  );
  await sql.query(
    `update touchpoints set distributed_qty = distributed_qty + $3, status = case when status = 'draft' then 'in_market' else status end
     where id = $1 and user_id = $2`,
    [touchpointId, userId, qty],
  );
  return { id };
}

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  scopes: Scope[];
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

export async function listKeys(userId: string): Promise<ApiKeyRow[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, name, prefix, scopes, last_used_at, revoked_at, created_at from api_keys where user_id = $1 order by created_at desc`,
    [userId],
  );
  return rows.map((r) => ({
    id: str(r.id),
    name: str(r.name),
    prefix: str(r.prefix),
    scopes: parseScopes(str(r.scopes)),
    lastUsedAt: iso(r.last_used_at),
    revokedAt: iso(r.revoked_at),
    createdAt: iso(r.created_at) ?? "",
  }));
}

export async function createKey(userId: string, name: string, scopes: Scope[]) {
  const cleanName = name.trim().slice(0, 60);
  if (!cleanName) return { error: "Name the key." };
  const unique = [...new Set(scopes)];
  if (!unique.length) return { error: "Pick at least one scope." };
  const held = await takeSlot(userId, "keys");
  if (held) return { error: held };
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  const token = `slt_live_${randomFrom(alphabet, 24)}`;
  const prefix = token.slice(0, 16);
  const sql = await getSql();
  const id = newId("key");
  await sql.query(
    `insert into api_keys (id, user_id, name, prefix, key_hash, scopes) values ($1,$2,$3,$4,$5,$6)`,
    [id, userId, cleanName, prefix, await sha256(token), unique.join(",")],
  );
  return { token, key: (await listKeys(userId)).find((k) => k.id === id)! };
}

export async function revokeKey(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query(
    `update api_keys set revoked_at = now() where id = $1 and user_id = $2 and revoked_at is null returning id`,
    [id, userId],
  );
  if (rows.length > 0) await releaseSlot(userId, "keys");
  return rows.length > 0;
}

export async function authenticateKey(token: string) {
  if (!token.startsWith("slt_live_")) return null;
  const sql = await getSql();
  const hash = await sha256(token);
  const rows = await sql.query<Row>(
    `select id, user_id, scopes, revoked_at from api_keys where key_hash = $1`,
    [hash],
  );
  const row = rows[0];
  if (!row || row.revoked_at) return null;
  return { userId: str(row.user_id), scopes: parseScopes(str(row.scopes)), keyId: str(row.id) };
}

export async function touchKey(keyId: string) {
  const sql = await getSql();
  await sql.query(
    `update api_keys set last_used_at = now()
     where id = $1 and (last_used_at is null or last_used_at < now() - interval '60 seconds')`,
    [keyId],
  );
}

export type WebhookRow = {
  id: string;
  url: string;
  secret: string;
  events: string[];
  active: boolean;
  createdAt: string;
};

export async function listWebhooks(userId: string): Promise<WebhookRow[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, url, secret, events, active, created_at from webhooks where user_id = $1 order by created_at desc`,
    [userId],
  );
  const key = signingSecret();
  for (const row of rows) {
    const stored = str(row.secret);
    if (stored && !sealedSecret(stored)) {
      await sql.query(`update webhooks set secret = $1 where id = $2 and secret = $3`, [sealSecret(stored, key), str(row.id), stored]);
    }
  }
  return rows.map((r) => ({
    id: str(r.id),
    url: str(r.url),
    secret: openSecret(str(r.secret), key),
    events: str(r.events).split(",").filter(Boolean),
    active: Boolean(r.active),
    createdAt: iso(r.created_at) ?? "",
  }));
}

export async function createWebhook(userId: string, url: string, events: string[]) {
  const { assertPublicWebhook } = await import("./guard.server");
  const issue = await assertPublicWebhook(url);
  if (issue) return { error: issue };
  const allowed = events.filter((event) => event === "scan.recorded" || event === "scan.converted" || event === "code.expired");
  if (!allowed.length) return { error: "Pick at least one event." };
  const held = await takeSlot(userId, "webhooks");
  if (held) return { error: held };
  const secret = `whsec_${randomFrom("0123456789abcdef", 36)}`;
  const sql = await getSql();
  const id = newId("wh");
  await sql.query(`insert into webhooks (id, user_id, url, secret, events) values ($1,$2,$3,$4,$5)`, [
    id,
    userId,
    url.trim(),
    sealSecret(secret, signingSecret()),
    allowed.join(","),
  ]);
  const hook = (await listWebhooks(userId)).find((w) => w.id === id);
  return hook ? { webhook: hook } : { error: "Could not save webhook." };
}

export async function enqueueWebhookJob(userId: string, event: string, payload: unknown) {
  const sql = await getSql();
  await sql.query(`insert into webhook_jobs (id, user_id, event, payload) values ($1,$2,$3,$4::jsonb)`, [
    newId("job"),
    userId,
    event,
    JSON.stringify(payload ?? {}),
  ]);
}

export async function claimWebhookJobs(limit: number) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `with picked as (
       select id from webhook_jobs
       where run_after <= now()
         and (locked_until is null or locked_until < now())
         and attempts < 5
       order by created_at asc
       limit $1
       for update skip locked
     )
     update webhook_jobs j
     set attempts = j.attempts + 1,
         locked_until = now() + interval '2 minutes'
     from picked
     where j.id = picked.id
     returning j.id, j.user_id, j.event, j.payload, j.attempts`,
    [limit],
  );
  return rows.map((row) => ({
    id: str(row.id),
    userId: str(row.user_id),
    event: str(row.event),
    payload: asObj(row.payload),
    attempts: num(row.attempts),
  }));
}

export async function finishWebhookJob(id: string) {
  const sql = await getSql();
  await sql.query(`delete from webhook_jobs where id = $1`, [id]);
}

/** Remember endpoints that already accepted this event, then wait. */
export async function markWebhookProgress(id: string, payload: unknown, delaySeconds: number) {
  const sql = await getSql();
  await sql.query(
    `update webhook_jobs
     set payload = $2::jsonb,
         locked_until = null,
         run_after = now() + ($3 || ' seconds')::interval
     where id = $1`,
    [id, JSON.stringify(payload ?? {}), String(delaySeconds)],
  );
}

export async function deleteWebhook(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query(`delete from webhooks where id = $1 and user_id = $2 returning id`, [id, userId]);
  if (rows.length > 0) await releaseSlot(userId, "webhooks");
  return rows.length > 0;
}

export async function listDeliveries(userId: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, webhook_id, event, ok, status_code, detail, created_at
     from webhook_deliveries where user_id = $1 order by created_at desc limit 30`,
    [userId],
  );
  return rows.map((r) => ({
    id: str(r.id),
    webhookId: str(r.webhook_id),
    event: str(r.event),
    ok: Boolean(r.ok),
    statusCode: numOrNull(r.status_code),
    detail: str(r.detail),
    createdAt: iso(r.created_at) ?? "",
  }));
}

export async function recordDelivery(input: {
  webhookId: string;
  userId: string;
  event: string;
  ok: boolean;
  statusCode: number | null;
  detail: string;
}) {
  const sql = await getSql();
  await sql.query(
    `insert into webhook_deliveries (id, webhook_id, user_id, event, ok, status_code, detail)
     values ($1,$2,$3,$4,$5,$6,$7)`,
    [newId("dlv"), input.webhookId, input.userId, input.event, input.ok, input.statusCode, input.detail.slice(0, 240)],
  );
}

export async function activeWebhooks(userId: string, event: string) {
  const all = await listWebhooks(userId);
  return all.filter((w) => w.active && w.events.includes(event));
}

export async function bulkLinks(userId: string, urls: string[]) {
  const clean = urls.map((u) => u.trim()).filter(Boolean).slice(0, 25);
  if (!clean.length) return { error: "Add at least one URL." };
  const created: CodeRow[] = [];
  const errors: string[] = [];
  for (const url of clean) {
    let host = url;
    try {
      host = new URL(url).host + new URL(url).pathname;
    } catch {
      errors.push(url);
      continue;
    }
    const payload = { ...emptyPayloadSafe(), url };
    const result = await createCodeForUser(userId, {
      name: host.slice(0, 80),
      kind: "link",
      tracked: true,
      slug: "",
      touchpointId: null,
      campaignId: null,
      payload,
      design: sanitizeDesign(null),
      iosUrl: "",
      androidUrl: "",
      desktopUrl: "",
      utmSource: "",
      utmMedium: "",
      utmCampaign: "",
      expiresAt: null,
      activeFrom: null,
      scanLimit: null,
      expiredMessage: "",
      tags: "import",
      passwordAction: "keep",
      password: "",
      gtin: "",
      gs1Lot: "",
      gs1Serial: "",
      routes: [],
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
    });
    if ("error" in result) errors.push(`${url}: ${result.error}`);
    else created.push(result.code);
  }
  return { created, errors };
}

function emptyPayloadSafe(): CodePayload {
  return normalizePayload({});
}

export async function seedSample(userId: string) {
  if (isProductionRuntime()) return { error: "Sample data is not available in production." };
  const sql = await getSql();
  const scans = await sql.query(`select 1 from scans where user_id = $1 limit 1`, [userId]);
  if (scans.length) return { error: "Sample data cannot load once the studio has scans." };
  const existing = await listCodes(userId, { limit: 1 });
  if (existing.codes.length) return { error: "Sample data only loads into an empty studio." };
  const harbor = await createTouchpoint(userId, {
    name: "Sample · Harbor windows",
    medium: "window",
    venue: "Harbor Market",
    city: "Lisbon",
    status: "in_market",
    printQty: 40,
    notes: "North and east glass. Removed after the weekend.",
    startsOn: "",
    endsOn: "",
  });
  const carton = await createTouchpoint(userId, {
    name: "Sample · Spring cartons",
    medium: "packaging",
    venue: "Line 2",
    city: "Portland",
    status: "in_market",
    printQty: 5000,
    notes: "Outer flap, lower right.",
    startsOn: "",
    endsOn: "",
  });
  if ("error" in harbor || "error" in carton) return { error: "Could not seed touchpoints." };
  await addDrop(userId, harbor.touchpoint.id, { qty: 40, placedOn: new Date().toISOString().slice(0, 10), note: "Hung before open" });
  await addDrop(userId, carton.touchpoint.id, { qty: 1200, placedOn: new Date().toISOString().slice(0, 10), note: "First pallet" });

  const base = sanitizeDesign(null);
  const samples: CodeInput[] = [
    {
      name: "Sample · Harbor menu",
      kind: "link",
      tracked: true,
      slug: "",
      touchpointId: harbor.touchpoint.id,
      campaignId: null,
      payload: { ...emptyPayloadSafe(), url: "https://example.com/harbor-menu" },
      design: base,
      iosUrl: "",
      androidUrl: "",
      desktopUrl: "",
      utmSource: "print",
      utmMedium: "window",
      utmCampaign: "harbor",
      expiresAt: null,
      activeFrom: null,
      scanLimit: null,
      expiredMessage: "",
      tags: "sample",
      passwordAction: "keep",
      password: "",
      gtin: "",
      gs1Lot: "",
      gs1Serial: "",
      routes: [],
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
    },
    {
      name: "Sample · Guest wifi",
      kind: "wifi",
      tracked: true,
      slug: "",
      touchpointId: harbor.touchpoint.id,
      campaignId: null,
      payload: { ...emptyPayloadSafe(), ssid: "Harbor-Guest", wifiPassword: "market-days", security: "WPA" },
      design: { ...base, fg: "#0f6e56" },
      iosUrl: "",
      androidUrl: "",
      desktopUrl: "",
      utmSource: "",
      utmMedium: "",
      utmCampaign: "",
      expiresAt: null,
      activeFrom: null,
      scanLimit: null,
      expiredMessage: "Ask the counter for the new network.",
      tags: "sample",
      passwordAction: "keep",
      password: "",
      gtin: "",
      gs1Lot: "",
      gs1Serial: "",
      routes: [],
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
    },
    {
      name: "Sample · Carton reorder",
      kind: "link",
      tracked: true,
      slug: "",
      touchpointId: carton.touchpoint.id,
      campaignId: null,
      payload: { ...emptyPayloadSafe(), url: "https://example.com/reorder" },
      design: { ...base, fg: "#b4532a" },
      iosUrl: "",
      androidUrl: "",
      desktopUrl: "",
      utmSource: "packaging",
      utmMedium: "carton",
      utmCampaign: "spring",
      expiresAt: new Date(Date.now() + 5 * 86400000).toISOString(),
      activeFrom: null,
      scanLimit: 20000,
      expiredMessage: "This run has ended.",
      tags: "sample",
      passwordAction: "keep",
      password: "",
      gtin: "",
      gs1Lot: "",
      gs1Serial: "",
      routes: [],
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
    },
  ];
  const codes: CodeRow[] = [];
  for (const sample of samples) {
    const result = await createCodeForUser(userId, sample);
    if ("code" in result) codes.push(result.code);
  }
  if (!codes.length) return { error: "Could not seed symbols." };
  const devices = ["mobile", "mobile", "desktop", "tablet"];
  const oses = ["iOS", "Android", "macOS", "iOS"];
  const browsers = ["Safari", "Chrome", "Safari", "Safari"];
  for (const code of codes) {
    const n = code.kind === "wifi" ? 18 : 36;
    for (let g = 1; g <= n; g += 1) {
      const i = g % 4;
      await sql.query(
        `insert into scans (id, code_id, user_id, scanned_at, fingerprint, device, os, browser, referrer, locale, is_unique, outcome)
         values ($1,$2,$3, now() - ($4 || ' hours')::interval, $5, $6, $7, $8, '', 'en', $9, 'redirect')`,
        [newId("scan"), code.id, userId, String(g * 7), `seed-${code.id}-${g}`, devices[i], oses[i], browsers[i], g % 5 !== 0],
      );
    }
    await sql.query(
      `update qr_codes set
         scan_count = (select count(*)::int from scans where code_id = $1),
         unique_count = (select count(*)::int from scans where code_id = $1 and is_unique),
         success_count = (select count(*)::int from scans where code_id = $1 and outcome in ('redirect', 'view'))
       where id = $1 and user_id = $2`,
      [code.id, userId],
    );
    await sql.query(
      `insert into scan_days (code_id, user_id, day, scans)
       select code_id, user_id, (scanned_at at time zone 'utc')::date, count(*)::int
       from scans where code_id = $1
       group by 1, 2, 3
       on conflict (code_id, day) do update set scans = excluded.scans`,
      [code.id],
    );
    await sql.query(
      `insert into scan_seen (code_id, user_id, fingerprint)
       select distinct code_id, user_id, fingerprint from scans
       where code_id = $1 and fingerprint <> ''
       on conflict (code_id, fingerprint) do nothing`,
      [code.id],
    );
  }
  await saveSettings(userId, { workspaceName: "Sample studio", publicBase: "" });
  return { ok: true };
}

export async function markExpired(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query(
    `update qr_codes set status = 'expired', updated_at = now()
     where id = $1 and user_id = $2 and status = 'active' returning id`,
    [id, userId],
  );
  return rows.length > 0;
}

export async function recordScan(input: {
  codeId: string;
  userId: string;
  fingerprint: string;
  device: string;
  os: string;
  browser: string;
  referrer: string;
  locale: string;
  country?: string;
  region?: string;
  city?: string;
  outcome: string;
  routeKey?: string;
}) {
  const sql = await getSql();
  const gate = await sql.query<Row>(
    `select
       (select id from scans where code_id = $1 and fingerprint = $2 and scanned_at > now() - interval '20 seconds' limit 1) as recent,
       (select 1 from scans where code_id = $1 and scanned_at > now() - interval '1 minute' offset 119 limit 1) as flooded`,
    [input.codeId, input.fingerprint],
  );
  if (gate[0]?.recent) return { recorded: false, unique: false, scanId: null as string | null, capped: false };
  if (gate[0]?.flooded != null) return { recorded: false, unique: false, scanId: null as string | null, capped: false };
  const towardCap = input.outcome === "redirect" || input.outcome === "view";
  if (towardCap) {
    const claimed = await claimSuccessSlot((text, params) => sql.query(text, params), input.codeId, input.userId);
    if (!claimed) return { recorded: false, unique: false, scanId: null as string | null, capped: true };
  }
  const scanId = newId("scan");
  const rows = await sql.query<Row>(
    `with seen as (
       insert into scan_seen (code_id, user_id, fingerprint)
       values ($2, $3, $4)
       on conflict (code_id, fingerprint) do nothing
       returning code_id
     ),
     inserted as (
       insert into scans (id, code_id, user_id, fingerprint, device, os, browser, referrer, locale, is_unique, outcome, country, region, city, route_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9, (select count(*) from seen) > 0, $10,$11,$12,$13,$14)
       returning code_id, user_id, scanned_at
     ),
     day as (
       insert into scan_days (code_id, user_id, day, scans)
       select code_id, user_id, (scanned_at at time zone 'utc')::date, 1 from inserted
       on conflict (code_id, day) do update set scans = scan_days.scans + 1
       returning code_id
     )
     update qr_codes set
       scan_count = scan_count + 1,
       unique_count = unique_count + (select count(*)::int from seen),
       updated_at = now()
     where id = (select code_id from inserted) and user_id = $3
     returning (select count(*)::int from seen) as unique_n`,
    [
      scanId,
      input.codeId,
      input.userId,
      input.fingerprint,
      input.device,
      input.os,
      input.browser,
      referrerPath(input.referrer),
      input.locale,
      input.outcome,
      countryCode(input.country),
      cleanPlace(input.region, 40),
      cleanPlace(input.city, 80),
      cleanRouteKey(input.routeKey),
    ],
  );
  const unique = num(rows[0]?.unique_n) > 0;
  return { recorded: true, unique, scanId, capped: false };
}

function cleanPlace(value: string | undefined, max: number): string {
  return (value ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

export async function closeScan(scanId: string, kind: string, userId?: string) {
  if (!isScanKind(kind)) return { error: "Outcome must be review, signup, or add_to_cart." };
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select s.id, s.code_id, s.user_id, s.scanned_at, c.touchpoint_id
     from scans s join qr_codes c on c.id = s.code_id
     where s.id = $1`,
    [scanId],
  );
  const scan = rows[0];
  if (!scan || (userId && str(scan.user_id) !== userId)) return { error: "Unknown scan." };
  const at = iso(scan.scanned_at);
  if (!at || Date.now() - new Date(at).getTime() > 30 * 86400000) return { error: "This scan can no longer be closed." };
  const touch = str(scan.touchpoint_id);
  const inserted = await sql.query<Row>(
    `insert into scan_outcomes (scan_id, code_id, user_id, touchpoint_id, kind)
     values ($1,$2,$3,$4,$5)
     on conflict (scan_id) do nothing
     returning kind`,
    [scanId, str(scan.code_id), str(scan.user_id), touch || null, kind],
  );
  if (!inserted.length) {
    const existing = await sql.query<Row>(`select kind from scan_outcomes where scan_id = $1`, [scanId]);
    return { ok: true as const, created: false, kind: str(existing[0]?.kind), userId: str(scan.user_id), codeId: str(scan.code_id) };
  }
  return { ok: true as const, created: true, kind, userId: str(scan.user_id), codeId: str(scan.code_id) };
}

export async function recentDeniedCount(codeId: string, fingerprint: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select count(*)::int as n from scans
     where code_id = $1 and fingerprint = $2 and outcome = 'denied'
       and scanned_at > now() - interval '15 minutes'`,
    [codeId, fingerprint],
  );
  return num(rows[0]?.n);
}

export async function recentDeniedCountForCode(codeId: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select count(*)::int as n from scans
     where code_id = $1 and outcome = 'denied'
       and scanned_at > now() - interval '15 minutes'`,
    [codeId],
  );
  return num(rows[0]?.n);
}

export async function upgradeGatePassword(userId: string, codeId: string, password: string) {
  const next = await hashPassword(password);
  const sql = await getSql();
  await sql.query(`update qr_codes set password_hash = $3, updated_at = now() where id = $1 and user_id = $2`, [
    codeId,
    userId,
    next,
  ]);
  return next;
}

export async function gateToken(passwordHash: string, slug: string) {
  return sha256(`gate:${passwordHash}:${slug}`);
}

export async function verifyGate(password: string, passwordHash: string) {
  return checkPassword(password, passwordHash);
}

const SHARE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function shareToken(): string {
  return randomFrom(SHARE_ALPHABET, 24);
}

export async function exportScans(userId: string, span: ReportWindow, codeId: string | null, campaignId: string | null = null) {
  const sql = await getSql();
  const { start, end } = windowBounds(span);
  const rows = await sql.query<Row>(
    `select s.scanned_at, c.name as symbol, s.device, s.os, s.browser, s.locale, s.outcome, s.country, s.region, s.city, s.is_unique, s.route_key,
            coalesce((select kind from scan_outcomes o where o.scan_id = s.id), '') as closed
     from scans s join qr_codes c on c.id = s.code_id
     where s.user_id = $1 and ($2 = '' or s.code_id = $2) and ($3 = '' or c.campaign_id = $3)
       and s.scanned_at >= $4 and s.scanned_at < $5
     order by s.scanned_at desc
     limit 5000`,
    [userId, codeId ?? "", campaignId ?? "", start, end],
  );
  const csv = scanCsv(rows.map((row): CsvScan => {
    const time = iso(row.scanned_at) ?? "";
    const scan = {
      scannedAt: time,
      device: str(row.device),
      os: str(row.os),
      browser: str(row.browser),
      isUnique: Boolean(row.is_unique),
      outcome: str(row.outcome),
      city: str(row.city),
      region: str(row.region),
      country: str(row.country),
      routeKey: str(row.route_key),
    };
    return {
      story: scanStory(scan).line,
      time,
      symbol: str(row.symbol),
      device: scan.device,
      os: scan.os,
      browser: scan.browser,
      language: str(row.locale),
      outcome: scan.outcome,
      closed: str(row.closed),
      unique: scan.isUnique ? "yes" : "no",
      city: scan.city,
      region: scan.region,
      country: scan.country,
    };
  }));
  return { csv, filename: "sleet-scans.csv", truncated: rows.length >= 5000, error: "" };
}

export async function liveShare(userId: string, subject: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select token from report_shares where user_id = $1 and subject = $2 and subject_id = $3 and revoked_at is null`,
    [userId, subject, id],
  );
  return { token: str(rows[0]?.token) };
}

export async function openShare(userId: string, subject: string, id: string) {
  if (subject !== "code" && subject !== "touchpoint") return { error: "Unknown report." };
  if (subject === "code" && !(await getCode(userId, id))) return { error: "Symbol not found." };
  if (subject !== "code" && !(await getTouchpoint(userId, id))) return { error: "Touchpoint not found." };
  const sql = await getSql();
  await sql.query(
    `update report_shares set revoked_at = now() where user_id = $1 and subject = $2 and subject_id = $3 and revoked_at is null`,
    [userId, subject, id],
  );
  const token = shareToken();
  await sql.query(
    `insert into report_shares (id, user_id, token, subject, subject_id) values ($1,$2,$3,$4,$5)`,
    [newId("share"), userId, token, subject, id],
  );
  return { token };
}

export async function revokeShare(userId: string, subject: string, id: string) {
  const sql = await getSql();
  await sql.query(
    `update report_shares set revoked_at = now() where user_id = $1 and subject = $2 and subject_id = $3 and revoked_at is null`,
    [userId, subject, id],
  );
  return { revoked: true };
}

export async function publicReport(token: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(`select user_id, subject, subject_id from report_shares where token = $1 and revoked_at is null`, [token]);
  const share = rows[0];
  if (!share) return null;
  const userId = str(share.user_id);
  const id = str(share.subject_id);
  if (str(share.subject) === "touchpoint") {
    const touch = await getTouchpoint(userId, id);
    if (!touch) return null;
    const distributed = touch.touchpoint.distributedQty;
    return {
      subject: "touchpoint" as const,
      name: touch.touchpoint.name,
      scans: touch.touchpoint.scanCount,
      unique: touch.touchpoint.uniqueCount,
      yield: distributed > 0 ? touch.touchpoint.uniqueCount / distributed : null,
      rules: touch.rules,
    };
  }
  if (str(share.subject) !== "code") return null;
  const code = await getCode(userId, id);
  if (!code) return null;
  const stats = await codeStats(userId, id, daysWindow(30));
  return {
    subject: "code" as const,
    name: code.name,
    scans: code.scanCount,
    unique: code.uniqueCount,
    yield: null,
    rules: stats.rules,
  };
}

export async function latestScan(userId: string, codeId: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select s.id, s.scanned_at, o.kind
     from scans s left join scan_outcomes o on o.scan_id = s.id
     where s.user_id = $1 and s.code_id = $2 and s.outcome = 'redirect'
     order by s.scanned_at desc limit 1`,
    [userId, codeId],
  );
  const row = rows[0];
  if (!row) return null;
  return { id: str(row.id), scannedAt: iso(row.scanned_at) ?? "", closed: str(row.kind) };
}

export async function closeLatest(userId: string, codeId: string, kind: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id from scans where user_id = $1 and code_id = $2 and outcome = 'redirect' order by scanned_at desc limit 1`,
    [userId, codeId],
  );
  if (!rows[0]) return { error: "No scan to close." };
  return closeScan(str(rows[0].id), kind, userId);
}

export type CampaignRow = {
  id: string;
  name: string;
  status: CampaignStatus;
  startsAt: string | null;
  expiresAt: string | null;
  pausedMessage: string;
  scheduledMessage: string;
  expiredMessage: string;
  fenceLat: number | null;
  fenceLng: number | null;
  fenceRadiusM: number | null;
  members: number;
  scans: number;
  uniques: number;
  closed: number;
  createdAt: string;
  updatedAt: string;
};

function mapCampaign(row: Row): CampaignRow {
  return {
    id: str(row.id),
    name: str(row.name),
    status: str(row.status) === "paused" ? "paused" : "active",
    startsAt: iso(row.starts_at),
    expiresAt: iso(row.expires_at),
    pausedMessage: str(row.paused_message),
    scheduledMessage: str(row.scheduled_message),
    expiredMessage: str(row.expired_message),
    fenceLat: numOrNull(row.fence_lat),
    fenceLng: numOrNull(row.fence_lng),
    fenceRadiusM: numOrNull(row.fence_radius_m),
    members: num(row.members),
    scans: num(row.scans),
    uniques: num(row.uniques),
    closed: num(row.closed),
    createdAt: iso(row.created_at) ?? "",
    updatedAt: iso(row.updated_at) ?? "",
  };
}

const CAMPAIGN_SELECT = `
  select g.*,
    (select count(*)::int from qr_codes c where c.campaign_id = g.id and c.user_id = g.user_id) as members,
    (select coalesce(sum(scan_count),0)::int from qr_codes c where c.campaign_id = g.id and c.user_id = g.user_id) as scans,
    (select coalesce(sum(unique_count),0)::int from qr_codes c where c.campaign_id = g.id and c.user_id = g.user_id) as uniques,
    (select count(*)::int from scan_outcomes o join qr_codes c on c.id = o.code_id where c.campaign_id = g.id and c.user_id = g.user_id) as closed
  from campaigns g
`;

export async function listCampaigns(userId: string, span?: ReportWindow | null): Promise<CampaignRow[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${CAMPAIGN_SELECT} where g.user_id = $1 order by g.created_at desc`, [userId]);
  const mapped = rows.map(mapCampaign);
  if (!span) return mapped;
  const { start, end } = windowBounds(span);
  const counts = await sql.query<Row>(
    `select c.campaign_id as id,
            count(s.id)::int as scans,
            count(distinct s.fingerprint) filter (where s.fingerprint <> '')::int as uniques
     from qr_codes c
     left join scans s on s.code_id = c.id and s.scanned_at >= $2 and s.scanned_at < $3
     where c.user_id = $1 and c.campaign_id is not null and c.campaign_id <> ''
     group by c.campaign_id`,
    [userId, start, end],
  );
  const byId = new Map(counts.map((row) => [str(row.id), { scans: num(row.scans), uniques: num(row.uniques) }]));
  return mapped.map((row) => ({
    ...row,
    scans: byId.get(row.id)?.scans ?? 0,
    uniques: byId.get(row.id)?.uniques ?? 0,
  }));
}

export async function getCampaign(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${CAMPAIGN_SELECT} where g.user_id = $1 and g.id = $2`, [userId, id]);
  if (!rows[0]) return null;
  const codes = await sql.query<Row>(`${CODE_SELECT} where c.user_id = $1 and c.campaign_id = $2 order by c.created_at desc`, [userId, id]);
  return { campaign: mapCampaign(rows[0]), codes: codes.map(mapCode) };
}

export async function createCampaign(userId: string, input: CampaignInput): Promise<{ campaign: CampaignRow } | { error: string }> {
  const problem = campaignIssue(input);
  if (problem) return { error: problem };
  const held = await takeSlot(userId, "campaigns");
  if (held) return { error: held };
  const sql = await getSql();
  const id = newId("cmp");
  await sql.query(
    `insert into campaigns (id, user_id, name, status, starts_at, expires_at, paused_message, scheduled_message, expired_message, fence_lat, fence_lng, fence_radius_m)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      id,
      userId,
      input.name.trim(),
      input.status,
      input.startsAt,
      input.expiresAt,
      input.pausedMessage.trim().slice(0, 240),
      input.scheduledMessage.trim().slice(0, 240),
      input.expiredMessage.trim().slice(0, 240),
      input.fenceLat,
      input.fenceLng,
      input.fenceRadiusM,
    ],
  );
  const saved = await getCampaign(userId, id);
  return saved ? { campaign: saved.campaign } : { error: "Could not save the campaign." };
}

export async function updateCampaign(userId: string, id: string, input: CampaignInput): Promise<{ campaign: CampaignRow } | { error: string }> {
  const problem = campaignIssue(input);
  if (problem) return { error: problem };
  const sql = await getSql();
  const rows = await sql.query(
    `update campaigns set name = $3, status = $4, starts_at = $5, expires_at = $6,
       paused_message = $7, scheduled_message = $8, expired_message = $9,
       fence_lat = $10, fence_lng = $11, fence_radius_m = $12, updated_at = now()
     where id = $1 and user_id = $2 returning id`,
    [
      id,
      userId,
      input.name.trim(),
      input.status,
      input.startsAt,
      input.expiresAt,
      input.pausedMessage.trim().slice(0, 240),
      input.scheduledMessage.trim().slice(0, 240),
      input.expiredMessage.trim().slice(0, 240),
      input.fenceLat,
      input.fenceLng,
      input.fenceRadiusM,
    ],
  );
  if (!rows.length) return { error: "Campaign not found." };
  const saved = await getCampaign(userId, id);
  return saved ? { campaign: saved.campaign } : { error: "Campaign not found." };
}

export async function deleteCampaign(userId: string, id: string): Promise<{ deleted: true } | { error: string }> {
  const sql = await getSql();
  const members = await sql.query<Row>(`select count(*)::int as n from qr_codes where campaign_id = $1 and user_id = $2`, [id, userId]);
  if (num(members[0]?.n) > 0) return { error: "Remove its symbols before deleting the campaign." };
  const rows = await sql.query(`delete from campaigns where id = $1 and user_id = $2 returning id`, [id, userId]);
  if (!rows.length) return { error: "Campaign not found." };
  await releaseSlot(userId, "campaigns");
  return { deleted: true as const };
}

export async function inviteOpen(email: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query(
    `select id from platform_invites where lower(email) = $1 and accepted_at is null limit 1`,
    [email.trim().toLowerCase()],
  );
  return rows.length > 0;
}

const SLOT_COPY: Record<keyof typeof STUDIO_LIMITS, { noun: string; verb: string }> = {
  symbols: { noun: "symbols", verb: "Delete" },
  campaigns: { noun: "campaigns", verb: "Delete" },
  placements: { noun: "placements", verb: "Delete" },
  webhooks: { noun: "webhooks", verb: "Delete" },
  keys: { noun: "keys", verb: "Revoke" },
  people: { noun: "people", verb: "Remove" },
};

/** One statement. A second create waits on the row lock, then sees the new count. */
async function takeSlot(userId: string, kind: keyof typeof STUDIO_LIMITS): Promise<string | null> {
  const sql = await getSql();
  const limit = STUDIO_LIMITS[kind];
  const rows = await sql.query<Row>(
    `insert into studio_slots (user_id, kind, n)
     values ($1, $2, 1)
     on conflict (user_id, kind) do update
       set n = studio_slots.n + 1
       where studio_slots.n < $3
     returning n`,
    [userId, kind, limit],
  );
  if (rows.length) return null;
  const copy = SLOT_COPY[kind];
  return studioLimitMessage(copy.noun, limit, copy.verb);
}

async function releaseSlot(userId: string, kind: keyof typeof STUDIO_LIMITS) {
  const sql = await getSql();
  await sql.query(`update studio_slots set n = greatest(n - 1, 0) where user_id = $1 and kind = $2`, [userId, kind]);
}

export async function takeRateHit(bucket: string, limit: number, windowSeconds: number): Promise<{ ok: true } | { ok: false; retryAfter: number }> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `insert into rate_buckets (bucket, window_start, hits)
     values ($1, now(), 1)
     on conflict (bucket) do update set
       hits = case
         when rate_buckets.window_start > now() - ($2 || ' seconds')::interval then rate_buckets.hits + 1
         else 1
       end,
       window_start = case
         when rate_buckets.window_start > now() - ($2 || ' seconds')::interval then rate_buckets.window_start
         else now()
       end
     returning hits, extract(epoch from window_start) as window_epoch`,
    [bucket, String(windowSeconds)],
  );
  const hits = num(rows[0]?.hits);
  if (hits > limit) {
    const retryAfter = Math.max(1, Math.ceil(num(rows[0]?.window_epoch) + windowSeconds - Date.now() / 1000));
    return { ok: false, retryAfter };
  }
  return { ok: true };
}

export async function readIdempotency(userId: string, method: string, path: string, key: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select request_hash, status, response from idempotency_keys
     where user_id = $1 and method = $2 and path = $3 and idem_key = $4
       and created_at > now() - interval '24 hours'`,
    [userId, method, path, key],
  );
  const row = rows[0];
  if (!row) return null;
  return { hash: str(row.request_hash), status: num(row.status), body: str(row.response) };
}

export async function claimIdempotency(userId: string, method: string, path: string, key: string, hash: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query(
    `insert into idempotency_keys (user_id, method, path, idem_key, request_hash, status, response)
     values ($1,$2,$3,$4,$5,0,'')
     on conflict (user_id, method, path, idem_key) do nothing
     returning idem_key`,
    [userId, method, path, key, hash],
  );
  return rows.length > 0;
}

export async function finishIdempotency(
  userId: string,
  method: string,
  path: string,
  key: string,
  status: number,
  body: string,
) {
  const sql = await getSql();
  await sql.query(
    `update idempotency_keys set status = $5, response = $6
     where user_id = $1 and method = $2 and path = $3 and idem_key = $4`,
    [userId, method, path, key, status, body],
  );
}

export async function reclaimIdempotency(userId: string, method: string, path: string, key: string, hash: string): Promise<boolean> {
  const sql = await getSql();
  const rows = await sql.query(
    `update idempotency_keys
     set created_at = now(), response = ''
     where user_id = $1 and method = $2 and path = $3 and idem_key = $4
       and status = 0 and request_hash = $5
       and created_at < now() - interval '60 seconds'
     returning idem_key`,
    [userId, method, path, key, hash],
  );
  return rows.length > 0;
}

export async function dropIdempotency(userId: string, method: string, path: string, key: string) {
  const sql = await getSql();
  await sql.query(
    `delete from idempotency_keys where user_id = $1 and method = $2 and path = $3 and idem_key = $4 and status = 0`,
    [userId, method, path, key],
  );
}

export async function purgeExpiredScans() {
  const sql = await getSql();
  const days = String(retentionDays());
  await sql.query(
    `delete from scans where id in (
       select id from scans where scanned_at < now() - ($1 || ' days')::interval limit 500
     )`,
    [days],
  );
  await sql.query(
    `delete from idempotency_keys
     where created_at < now() - interval '24 hours'
        or (status = 0 and created_at < now() - interval '2 minutes')`,
  );
  await sql.query(`delete from rate_buckets where window_start < now() - interval '2 minutes'`);
}

export function studioReadiness() {
  return { production: isProductionRuntime(), checks: productionChecks(process.env, dbSource) };
}

export async function eraseWorkspace(userId: string) {
  const sql = await getSql();
  await sql.query(`delete from scans where user_id = $1`, [userId]);
  await sql.query(`delete from scan_days where user_id = $1`, [userId]);
  await sql.query(`delete from scan_seen where user_id = $1`, [userId]);
  await sql.query(`delete from qr_codes where user_id = $1`, [userId]);
  await sql.query(`delete from campaigns where user_id = $1`, [userId]);
  await sql.query(`delete from touchpoints where user_id = $1`, [userId]);
  await sql.query(`delete from webhook_deliveries where user_id = $1`, [userId]);
  await sql.query(`delete from webhook_jobs where user_id = $1`, [userId]);
  await sql.query(`delete from webhooks where user_id = $1`, [userId]);
  await sql.query(`delete from api_keys where user_id = $1`, [userId]);
  await sql.query(`delete from idempotency_keys where user_id = $1`, [userId]);
  await sql.query(`delete from studio_settings where user_id = $1`, [userId]);
  await sql.query(`delete from workspace_grants where owner_id = $1`, [userId]);
  await sql.query(`delete from studio_slots where user_id = $1`, [userId]);
  await sql.query(`delete from studio_focus where user_id = $1 or owner_id = $1`, [userId]);
  await sql.query(`delete from scan_reads where user_id = $1`, [userId]);
  return { ok: true as const };
}

export async function studioAccess(userId: string): Promise<{ ownerId: string; actorId: string; role: StudioRole; email: string }> {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select u.email as email, g.role as grant_role
     from "user" u
     left join studio_focus f on f.user_id = u.id
     left join workspace_grants g
       on g.owner_id = f.owner_id
      and lower(g.email) = lower(u.email)
      and g.revoked_at is null
      and g.owner_id <> u.id
     where u.id = $1`,
    [userId],
  );
  const email = str(rows[0]?.email).trim().toLowerCase();
  const grantRole = str(rows[0]?.grant_role);
  const focusRows = email
    ? await sql.query<Row>(`select owner_id from studio_focus where user_id = $1`, [userId])
    : [];
  const focus = str(focusRows[0]?.owner_id);
  if (!rows[0] || !email || !focus || focus === userId || !grantRole) {
    return { ownerId: userId, actorId: userId, role: "owner", email };
  }
  return {
    ownerId: focus,
    actorId: userId,
    role: grantRole === "viewer" ? "viewer" : "editor",
    email,
  };
}

export async function listStudios(userId: string): Promise<{ ownerId: string; role: StudioRole; name: string }[]> {
  const sql = await getSql();
  const self = await sql.query<Row>(
    `select u.email, coalesce(s.workspace_name, '') as name
     from "user" u
     left join studio_settings s on s.user_id = u.id
     where u.id = $1`,
    [userId],
  );
  const email = str(self[0]?.email).trim().toLowerCase();
  const ownName = str(self[0]?.name).trim() || "Your studio";
  if (!email) return [{ ownerId: userId, role: "owner", name: ownName }];
  const grants = await sql.query<Row>(
    `select g.owner_id, g.role, coalesce(s.workspace_name, '') as name
     from workspace_grants g
     left join studio_settings s on s.user_id = g.owner_id
     where lower(g.email) = $1 and g.revoked_at is null and g.owner_id <> $2
     order by g.created_at asc`,
    [email, userId],
  );
  return [
    { ownerId: userId, role: "owner", name: ownName },
    ...grants.map((row) => ({
      ownerId: str(row.owner_id),
      role: (str(row.role) === "viewer" ? "viewer" : "editor") as StudioRole,
      name: str(row.name).trim() || "Shared studio",
    })),
  ];
}

export async function setStudioFocus(userId: string, ownerId: string): Promise<{ ok: true } | { error: string }> {
  const sql = await getSql();
  if (ownerId === userId) {
    await sql.query(`delete from studio_focus where user_id = $1`, [userId]);
    return { ok: true };
  }
  const studios = await listStudios(userId);
  if (!studios.some((studio) => studio.ownerId === ownerId && studio.role !== "owner")) {
    return { error: "That studio is not open to you." };
  }
  await sql.query(
    `insert into studio_focus (user_id, owner_id) values ($1, $2)
     on conflict (user_id) do update set owner_id = excluded.owner_id`,
    [userId, ownerId],
  );
  return { ok: true };
}

export async function listGrants(ownerId: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, email, role, created_at from workspace_grants
     where owner_id = $1 and revoked_at is null
     order by created_at desc`,
    [ownerId],
  );
  return rows.map((row) => ({ id: str(row.id), email: str(row.email), role: str(row.role) === "viewer" ? "viewer" as const : "editor" as const, createdAt: iso(row.created_at) ?? "" }));
}

export async function inviteGrant(ownerId: string, email: string, role: string, ownerEmail: string) {
  const problem = inviteIssue({ email, ownerEmail, role });
  if (problem) return { error: problem };
  const saved = grantRole(role) as GrantRole;
  const sql = await getSql();
  const address = email.trim().toLowerCase();
  const existing = await sql.query<Row>(
    `select id from workspace_grants where owner_id = $1 and lower(email) = $2 and revoked_at is null`,
    [ownerId, address],
  );
  if (existing[0]) {
    await sql.query(`update workspace_grants set role = $2 where id = $1`, [str(existing[0].id), saved]);
    return { grant: { id: str(existing[0].id), email: address, role: saved } };
  }
  const held = await takeSlot(ownerId, "people");
  if (held) return { error: held };
  const id = newId("grant");
  await sql.query(
    `insert into workspace_grants (id, owner_id, email, role) values ($1,$2,$3,$4)`,
    [id, ownerId, address, saved],
  );
  return { grant: { id, email: address, role: saved } };
}

export async function revokeGrant(ownerId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `update workspace_grants set revoked_at = now() where id = $1 and owner_id = $2 and revoked_at is null returning id`,
    [id, ownerId],
  );
  if (rows.length > 0) await releaseSlot(ownerId, "people");
  return { revoked: rows.length > 0 };
}

export async function listReads(userId: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select id, text, read_at from scan_reads where user_id = $1 order by read_at desc limit 30`,
    [userId],
  );
  return rows.map((row) => ({ id: str(row.id), text: str(row.text), readAt: iso(row.read_at) ?? "" }));
}

export async function saveRead(userId: string, text: string) {
  const value = text.replace(/\s+/g, " ").trim().slice(0, 2000);
  if (!value) return { error: "Nothing to keep." };
  const sql = await getSql();
  const id = newId("read");
  await sql.query(`insert into scan_reads (id, user_id, text) values ($1,$2,$3)`, [id, userId, value]);
  return { read: { id, text: value } };
}

export async function deleteRead(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query<Row>(`delete from scan_reads where id = $1 and user_id = $2 returning id`, [id, userId]);
  return { deleted: rows.length > 0 };
}
