import { getSql } from "@/lib/db";
import { asOpenCheck, asTxtCheck, challengeName, hostOk, hostVerdict, isHomepage, normalizeHost, txtMatches, type OpenCheck, type TxtCheck } from "./domain";
import { studioOpened, txtRecords } from "./domain.server";
import { PLATFORM_HOSTS } from "./hosts.ts";
import { platformAccess } from "./platform.server";
import { campaignIssue, inheritStatus, stateMessage, type CampaignInput, type CampaignStatus } from "./campaign";
import { cleanRouteKey, countryCode, countryName, mergeRules, scanCsv, type CountryStat, type CsvScan } from "./report";
import { configuredRouteKeys } from "./rules";
import { daysWindow, eachDay, previousWindow, windowBounds, type ReportWindow } from "./window";
import { clampLimit, decodeCursor, encodeCursor, likeQuery } from "./page";
import { normalizeGtin } from "./gs1";
import { sanitizeRules } from "./market";
import { isScanKind } from "./scan-token";
import {
  checkPassword,
  destinationLabel,
  effectiveStatus,
  hashPassword,
  isKind,
  mediumLabel,
  newId,
  normalizePayload,
  parseScopes,
  randomSlug,
  sanitizeDesign,
  sha256,
  slugOk,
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

export async function getSettings(userId: string) {
  await ensureSettings(userId);
  const sql = await getSql();
  const rows = await sql.query<Row>(
    `select workspace_name, public_base, domain_host, domain_token, domain_status, domain_txt, domain_open, platform_host from studio_settings where user_id = $1`,
    [userId],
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
    ...(await platformChoice(userId, str(rows[0]?.platform_host))),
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

export async function listCodes(
  userId: string,
  page: { limit?: number; cursor?: string | null; q?: string } = {},
): Promise<{ codes: CodeRow[]; nextCursor: string | null }> {
  const sql = await getSql();
  const limit = clampLimit(page.limit, 40);
  const cursor = decodeCursor(page.cursor);
  const q = likeQuery(page.q ?? "");
  const rows = await sql.query<Row>(
    `${CODE_SELECT}
     where c.user_id = $1
       and ($2::timestamptz is null or (c.created_at, c.id) < ($2::timestamptz, $3))
       and ($4 = '' or c.name ilike $4 or c.slug ilike $4 or c.destination ilike $4 or c.tags ilike $4)
     order by c.created_at desc, c.id desc
     limit $5`,
    [userId, cursor?.time ?? null, cursor?.id ?? "", q, limit + 1],
  );
  const pageRows = rows.slice(0, limit);
  const last = pageRows[pageRows.length - 1];
  return {
    codes: pageRows.map(mapCode),
    nextCursor: rows.length > limit && last ? encodeCursor(iso(last.created_at) ?? "", str(last.id)) : null,
  };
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

async function insertCode(userId: string, input: CodeInput, slug: string, passwordHash: string, campaignId: string | null) {
  const sql = await getSql();
  const id = newId("code");
  const touch = await ownedTouchpoint(userId, input.touchpointId);
  const tracked = input.kind === "smart" || input.kind === "gs1" ? true : input.tracked;
  const gtin = input.kind === "gs1" ? normalizeGtin(input.gtin) : "";
  const rules = storedRoutes(input.kind, input.routes);
  await sql.query(
    `insert into qr_codes (
      id, user_id, touchpoint_id, name, slug, kind, tracked, status, destination,
      payload, design, ios_url, android_url, desktop_url, utm_source, utm_medium, utm_campaign,
      password_hash, expires_at, active_from, scan_limit, expired_message, tags,
      gtin, gs1_lot, gs1_serial, routes, campaign_id, fence_lat, fence_lng, fence_radius_m
    ) values (
      $1,$2,$3,$4,$5,$6,$7,'active',$8,
      $9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16,
      $17,$18,$19,$20,$21,$22,
      $23,$24,$25,$26::jsonb,$27,$28,$29,$30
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
    ],
  );
  return getCode(userId, id);
}

export async function createCodeForUser(userId: string, input: CodeInput): Promise<{ code: CodeRow } | { error: string }> {
  const problem = validateInput(input, "create");
  if (problem) return { error: problem };
  const campaign = await resolveCampaign(userId, input.campaignId);
  if ("error" in campaign) return campaign;
  let passwordHash = "";
  if (input.tracked && input.passwordAction === "set") passwordHash = await hashPassword(input.password.trim());
  const custom = input.slug.trim().toLowerCase();
  if (custom) {
    if (!slugOk(custom)) return { error: "Slugs use lowercase letters, numbers, and hyphens." };
    try {
      const code = await insertCode(userId, input, custom, passwordHash, campaign.id);
      if (!code) return { error: "Could not save the symbol." };
      return { code };
    } catch (error) {
      const message = uniqueMessage(error);
      if (message) return { error: message };
      throw error;
    }
  }
  for (let i = 0; i < 5; i += 1) {
    try {
      const code = await insertCode(userId, input, randomSlug(), passwordHash, campaign.id);
      if (!code) return { error: "Could not save the symbol." };
      return { code };
    } catch (error) {
      const message = uniqueMessage(error);
      if (!message) throw error;
      if (message !== "That slug is already in use.") return { error: message };
    }
  }
  return { error: "Could not allocate a slug. Try again." };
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
  try {
    await sql.query(
      `update qr_codes set
        touchpoint_id = $3, name = $4, slug = $5, kind = $6, tracked = $7, status = $8, destination = $9,
        payload = $10::jsonb, design = $11::jsonb, ios_url = $12, android_url = $13, desktop_url = $14,
        utm_source = $15, utm_medium = $16, utm_campaign = $17, password_hash = $18,
        expires_at = $19, active_from = $20, scan_limit = $21, expired_message = $22, tags = $23,
        gtin = $24, gs1_lot = $25, gs1_serial = $26, routes = $27::jsonb, campaign_id = $28,
        fence_lat = $29, fence_lng = $30, fence_radius_m = $31,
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
  routeKey: string;
};

export type DayPoint = { day: string; scans: number; unique: number };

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
    routeKey: str(row.route_key),
  };
}

function fillDays(rows: Row[], days: number): DayPoint[] {
  const map = new Map<string, DayPoint>();
  for (const row of rows) {
    const day = str(row.day).slice(0, 10);
    map.set(day, { day, scans: num(row.scans), unique: num(row.uniques) });
  }
  const out: DayPoint[] = [];
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  for (let i = 0; i < days; i += 1) {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    out.push(map.get(key) ?? { day: key, scans: 0, unique: 0 });
  }
  return out;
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
    `select id, scanned_at, device, os, browser, is_unique, outcome, referrer, locale, country, route_key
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
  const [series, outcomes, closed, devices, rules, countries, previous] = await Promise.all([
    sql.query<Row>(
      `select to_char(s.scanned_at at time zone 'utc', 'YYYY-MM-DD') as day,
              count(*)::int as scans,
              count(*) filter (where s.is_unique)::int as uniques
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5
       group by 1 order by 1`,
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
      `select s.route_key as key, count(*)::int as scans, count(*) filter (where s.is_unique)::int as uniques
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.outcome = 'redirect' and s.route_key <> '' and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.route_key`,
      args,
    ),
    sql.query<Row>(
      `select s.country, count(*)::int as scans, count(*) filter (where s.is_unique)::int as uniques
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.country <> '' and s.scanned_at >= $4 and s.scanned_at < $5
       group by s.country order by scans desc`,
      args,
    ),
    sql.query<Row>(
      `select count(*)::int as scans
       from scans s join qr_codes c on c.id = s.code_id
       where ${filter} and s.scanned_at >= $4 and s.scanned_at < $5`,
      [userId, scope.codeId, scope.campaignId, prev.start, prev.end],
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
    totals: {
      scans: days.reduce((sum, row) => sum + row.scans, 0),
      unique: days.reduce((sum, row) => sum + row.unique, 0),
      previous: num(previous[0]?.scans),
      closed: closedRows.reduce((sum, row) => sum + row.count, 0),
    },
  };
}

export async function codeStats(userId: string, codeId: string, span: ReportWindow = daysWindow(14)) {
  const code = await getCode(userId, codeId);
  const { start, end } = windowBounds(span);
  const [rollup, scans] = await Promise.all([
    scanRollup(userId, span, { codeId, campaignId: "" }, code ? configuredRouteKeys(code) : []),
    listScans(userId, codeId, { limit: 40, start, end }),
  ]);
  return { ...rollup, scans: scans.scans, scansCursor: scans.nextCursor };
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
  const [rollup, memberRows] = await Promise.all([
    scanRollup(
      userId,
      span,
      { codeId: "", campaignId },
      [...new Set(current.codes.flatMap((code) => configuredRouteKeys(code)))],
    ),
    sql.query<Row>(
      `select c.id, count(s.id)::int as scans, count(s.id) filter (where s.is_unique)::int as uniques
       from qr_codes c
       left join scans s on s.code_id = c.id and s.scanned_at >= $3 and s.scanned_at < $4
       where c.user_id = $1 and c.campaign_id = $2
       group by c.id`,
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
  return { ...rollup, name: current.campaign.name, status: current.campaign.status, members };
}

export async function overview(userId: string, span: ReportWindow = daysWindow(14)) {
  const sql = await getSql();
  const [counts, series, top, devices, expiring, yieldRow, recent, attention, placements, quiet, closedRows] = await Promise.all([
    sql.query<Row>(
      `select
         (select count(*)::int from qr_codes where user_id = $1 and status = 'active') as active_codes,
         (select count(*)::int from qr_codes where user_id = $1) as total_codes,
         (select count(*)::int from qr_codes where user_id = $1 and status = 'paused') as paused_codes,
         (select count(*)::int from qr_codes where user_id = $1 and password_hash <> '') as gated_codes,
         (select count(*)::int from scans where user_id = $1 and scanned_at > now() - interval '7 days') as scans7,
         (select count(*)::int from scans where user_id = $1 and is_unique and scanned_at > now() - interval '7 days') as unique7`,
      [userId],
    ),
    sql.query<Row>(
      `select to_char(scanned_at at time zone 'utc', 'YYYY-MM-DD') as day,
              count(*)::int as scans,
              count(*) filter (where is_unique)::int as uniques
       from scans
       where user_id = $1 and scanned_at > now() - interval '14 days'
       group by 1 order by 1`,
      [userId],
    ),
    sql.query<Row>(
      `select id, name, slug, kind, gtin, gs1_lot, gs1_serial, scan_count, unique_count from qr_codes
       where user_id = $1 and status <> 'archived'
       order by scan_count desc limit 5`,
      [userId],
    ),
    sql.query<Row>(
      `select device, count(*)::int as count from scans
       where user_id = $1 and scanned_at > now() - interval '30 days'
       group by device order by count desc`,
      [userId],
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
         coalesce((select sum(unique_count)::int from qr_codes c where c.touchpoint_id = t.id and c.user_id = t.user_id), 0) as uniques
       from touchpoints t
       where t.user_id = $1
       order by
         case when t.distributed_qty > 0 then 0 else 1 end,
         (coalesce((select sum(unique_count) from qr_codes c where c.touchpoint_id = t.id and c.user_id = t.user_id), 0)::float
           / nullif(t.distributed_qty, 0)) desc nulls last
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
       where user_id = $1 and created_at > now() - interval '7 days'
       group by kind`,
      [userId],
    ),
  ]);
  const distributed = num(yieldRow[0]?.distributed);
  const uniques = num(yieldRow[0]?.uniques);
  const bounds = windowBounds(span);
  const prev = windowBounds(previousWindow(span));
  const [inWindow, before, countryRows] = await Promise.all([
    sql.query<Row>(
      `select count(*)::int as scans, count(*) filter (where is_unique)::int as uniques
       from scans where user_id = $1 and scanned_at >= $2 and scanned_at < $3`,
      [userId, bounds.start, bounds.end],
    ),
    sql.query<Row>(
      `select count(*)::int as scans from scans where user_id = $1 and scanned_at >= $2 and scanned_at < $3`,
      [userId, prev.start, prev.end],
    ),
    sql.query<Row>(
      `select country, count(*)::int as scans, count(*) filter (where is_unique)::int as uniques
       from scans where user_id = $1 and country <> '' and scanned_at >= $2 and scanned_at < $3
       group by country order by scans desc`,
      [userId, bounds.start, bounds.end],
    ),
  ]);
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
    scans: num(inWindow[0]?.scans),
    unique: num(inWindow[0]?.uniques),
    scansPrev: num(before[0]?.scans),
    window: span,
    countries: countryRows.map((row) => ({ code: str(row.country), name: countryName(str(row.country)), scans: num(row.scans), unique: num(row.uniques) }) satisfies CountryStat),
    expiringSoon: num(expiring[0]?.count),
    offlineYield: distributed > 0 ? uniques / distributed : null,
    distributed,
    series: fillDays(series, 14),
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
    `select s.route_key as key, count(*)::int as scans, count(*) filter (where s.is_unique)::int as uniques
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
  const rawBytes = new Uint8Array(24);
  crypto.getRandomValues(rawBytes);
  const alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let body = "";
  for (const b of rawBytes) body += alphabet[b % alphabet.length];
  const token = `slt_live_${body}`;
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
  await sql.query(`update api_keys set last_used_at = now() where id = $1`, [str(row.id)]);
  return { userId: str(row.user_id), scopes: parseScopes(str(row.scopes)) };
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
  return rows.map((r) => ({
    id: str(r.id),
    url: str(r.url),
    secret: str(r.secret),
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
  const secretBytes = new Uint8Array(18);
  crypto.getRandomValues(secretBytes);
  const secret = `whsec_${[...secretBytes].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  const sql = await getSql();
  const id = newId("wh");
  await sql.query(`insert into webhooks (id, user_id, url, secret, events) values ($1,$2,$3,$4,$5)`, [
    id,
    userId,
    url.trim(),
    secret,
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

export async function rescheduleWebhookJob(id: string, delaySeconds: number) {
  const sql = await getSql();
  await sql.query(
    `update webhook_jobs set locked_until = null, run_after = now() + ($2 || ' seconds')::interval where id = $1`,
    [id, String(delaySeconds)],
  );
}

export async function deleteWebhook(userId: string, id: string) {
  const sql = await getSql();
  const rows = await sql.query(`delete from webhooks where id = $1 and user_id = $2 returning id`, [id, userId]);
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
  const sql = await getSql();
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
  outcome: string;
  country?: string;
  routeKey?: string;
}) {
  const sql = await getSql();
  const gate = await sql.query<Row>(
    `select
       (select id from scans where code_id = $1 and fingerprint = $2 and scanned_at > now() - interval '20 seconds' limit 1) as recent,
       (select id from scans where code_id = $1 and fingerprint = $2 and scanned_at > now() - interval '24 hours' limit 1) as prior,
       (select 1 from scans where code_id = $1 and scanned_at > now() - interval '1 minute' offset 119 limit 1) as flooded`,
    [input.codeId, input.fingerprint],
  );
  if (gate[0]?.recent) return { recorded: false, unique: false, scanId: null as string | null };
  if (gate[0]?.flooded != null) return { recorded: false, unique: false, scanId: null as string | null };
  const unique = gate[0]?.prior == null;
  const towardCap = input.outcome === "redirect" || input.outcome === "view" ? 1 : 0;
  const scanId = newId("scan");
  await sql.query(
    `with inserted as (
       insert into scans (id, code_id, user_id, fingerprint, device, os, browser, referrer, locale, is_unique, outcome, country, route_key)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$14,$15)
       returning id
     )
     update qr_codes set
       scan_count = scan_count + 1,
       unique_count = unique_count + $12,
       success_count = success_count + $13,
       updated_at = now()
     where id = $2 and user_id = $3`,
    [
      scanId,
      input.codeId,
      input.userId,
      input.fingerprint,
      input.device,
      input.os,
      input.browser,
      input.referrer.slice(0, 300),
      input.locale,
      unique,
      input.outcome,
      unique ? 1 : 0,
      towardCap,
      countryCode(input.country),
      cleanRouteKey(input.routeKey),
    ],
  );
  return { recorded: true, unique, scanId };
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
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return [...bytes].map((byte) => SHARE_ALPHABET[byte % SHARE_ALPHABET.length]).join("");
}

export async function exportScans(userId: string, span: ReportWindow, codeId: string | null) {
  const sql = await getSql();
  const { start, end } = windowBounds(span);
  const rows = await sql.query<Row>(
    `select s.scanned_at, c.name as symbol, s.device, s.os, s.browser, s.locale, s.outcome, s.country,
            coalesce((select kind from scan_outcomes o where o.scan_id = s.id), '') as closed
     from scans s join qr_codes c on c.id = s.code_id
     where s.user_id = $1 and ($2 = '' or s.code_id = $2) and s.scanned_at >= $3 and s.scanned_at < $4
     order by s.scanned_at desc
     limit 5000`,
    [userId, codeId ?? "", start, end],
  );
  const csv = scanCsv(rows.map((row): CsvScan => ({
    time: iso(row.scanned_at) ?? "",
    symbol: str(row.symbol),
    device: str(row.device),
    os: str(row.os),
    browser: str(row.browser),
    language: str(row.locale),
    outcome: str(row.outcome),
    closed: str(row.closed),
    country: str(row.country),
  })));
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

export async function listCampaigns(userId: string): Promise<CampaignRow[]> {
  const sql = await getSql();
  const rows = await sql.query<Row>(`${CAMPAIGN_SELECT} where g.user_id = $1 order by g.created_at desc`, [userId]);
  return rows.map(mapCampaign);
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
  return { deleted: true as const };
}
