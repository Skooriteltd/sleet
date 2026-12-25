import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  addDrop,
  bulkLinks,
  codeStats,
  claimDomain,
  choosePlatformHost,
  addPlatformHost,
  removePlatformHost,
  clearDomain,
  closeLatest,
  createCodeForUser,
  createKey,
  createTouchpoint,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  listCampaigns,
  getCampaign,
  campaignStats,
  createWebhook,
  deleteCodeForUser,
  deleteTouchpoint,
  deleteWebhook,
  exportScans,
  getCode,
  getSettings,
  getTouchpoint,
  listCodes,
  listTags,
  listScans,
  listDeliveries,
  listKeys,
  listTouchpoints,
  listWebhooks,
  liveShare,
  latestScan,
  openShare,
  overview,
  publicReport,
  revokeKey,
  revokeShare,
  saveSettings,
  saveDigest,
  saveBrand,
  applyBrand,
  seedSample,
  eraseWorkspace,
  studioReadiness,
  studioAccess,
  listStudios,
  setStudioFocus,
  listGrants,
  inviteGrant,
  revokeGrant,
  listReads,
  saveRead,
  deleteRead,
  setCodeStatus,
  updateCodeForUser,
  updateTouchpoint,
  verifyDomain,
  type TouchInput,
} from "./data.server";
import { ownerDenied, writeDenied } from "./access";
import { isProductionRuntime, mailReady, signupOpen } from "./runtime";
import { type CampaignInput } from "./campaign";
import { acceptInvite, createPlatformInvite, peekInvite, platformOverview, revokePlatformInvite, setPlatformRole } from "./platform.server";
import { type PlatformRole } from "./platform";
import { testWebhook } from "./hooks.server";
import { isKind, parseScopes, type CodeInput, type CodeStatus, type Scope } from "./model";
import { reportWindow, windowBounds } from "./window";

async function reader(userId: string) {
  return studioAccess(userId);
}

async function writer(userId: string) {
  const access = await studioAccess(userId);
  const error = writeDenied(access.role);
  return error ? { ...access, error } : access;
}

async function owner(userId: string) {
  const access = await studioAccess(userId);
  const error = ownerDenied(access.role);
  return error ? { ...access, error } : access;
}

export const fetchOverview = createServerFn({ method: "GET" })
  .validator((input: { preset?: string; from?: string; to?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => overview((await reader(context.userId)).ownerId, reportWindow(data)));

export const fetchCodes = createServerFn({ method: "GET" })
  .validator((input: { cursor?: string; q?: string; segment?: string; kind?: string; tag?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await reader(context.userId);
    return listCodes(access.ownerId, { cursor: data.cursor, q: data.q, segment: data.segment, kind: data.kind, tag: data.tag, limit: 40 });
  });

export const fetchTags = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listTags((await reader(context.userId)).ownerId));

export const fetchScans = createServerFn({ method: "POST" })
  .validator((input: { id: string; cursor?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await reader(context.userId);
    const span = data.from && data.to ? reportWindow({ preset: "custom", from: data.from, to: data.to }) : null;
    const bounds = span ? windowBounds(span) : { start: null, end: null };
    return listScans(access.ownerId, data.id, { cursor: data.cursor, limit: 40, start: bounds.start, end: bounds.end });
  });

export const fetchCode = createServerFn({ method: "POST" })
  .validator((input: { id: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await reader(context.userId);
    const code = await getCode(access.ownerId, data.id);
    if (!code) return null;
    const [stats, latest] = await Promise.all([
      codeStats(access.ownerId, data.id, reportWindow(data)),
      latestScan(access.ownerId, data.id),
    ]);
    return { code, stats, latest };
  });

export const closeLatestVisit = createServerFn({ method: "POST" })
  .validator((input: { id: string; kind: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return closeLatest(access.ownerId, data.id, data.kind);
  });

export const downloadScans = createServerFn({ method: "POST" })
  .validator((input: { codeId?: string; campaignId?: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => exportScans((await reader(context.userId)).ownerId, reportWindow(data), data.codeId || null, data.campaignId || null));

export const fetchShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => liveShare((await reader(context.userId)).ownerId, data.subject, data.id));

export const createShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return openShare(access.ownerId, data.subject, data.id);
  });

export const dropShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return revokeShare(access.ownerId, data.subject, data.id);
  });

export const readPublicReport = createServerFn({ method: "GET" })
  .validator((token: string) => token)
  .handler(async ({ data }) => publicReport(data));

export const createCode = createServerFn({ method: "POST" })
  .validator((input: CodeInput) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return createCodeForUser(access.ownerId, data);
  });

export const updateCode = createServerFn({ method: "POST" })
  .validator((input: { id: string; code: CodeInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return updateCodeForUser(access.ownerId, data.id, data.code);
  });

export const changeStatus = createServerFn({ method: "POST" })
  .validator((input: { id: string; status: CodeStatus }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return setCodeStatus(access.ownerId, data.id, data.status);
  });

export const removeCode = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { deleted: false, error: access.error };
    return { deleted: await deleteCodeForUser(access.ownerId, data) };
  });

export const importLinks = createServerFn({ method: "POST" })
  .validator((urls: string[]) => urls.slice(0, 25))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return bulkLinks(access.ownerId, data);
  });

export const fetchPublicConfig = createServerFn({ method: "GET" }).handler(async () => ({
  openSignup: signupOpen(process.env),
  mail: mailReady(process.env),
  sample: !isProductionRuntime(),
}));

export const fetchReadiness = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async () => studioReadiness());

export const eraseStudio = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return eraseWorkspace(access.ownerId);
  });

export const loadSample = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return seedSample(access.ownerId);
  });

export const fetchCampaigns = createServerFn({ method: "GET" })
  .validator((input: { preset?: string; from?: string; to?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await reader(context.userId);
    const span = data.preset || data.from || data.to ? reportWindow(data) : null;
    return listCampaigns(access.ownerId, span);
  });

export const fetchCampaign = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => getCampaign((await reader(context.userId)).ownerId, data));

export const saveCampaign = createServerFn({ method: "POST" })
  .validator((input: { id?: string; campaign: CampaignInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return data.id ? updateCampaign(access.ownerId, data.id, data.campaign) : createCampaign(access.ownerId, data.campaign);
  });

export const removeCampaign = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return deleteCampaign(access.ownerId, data);
  });

export const fetchCampaignAnalytics = createServerFn({ method: "POST" })
  .validator((input: { id: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => campaignStats((await reader(context.userId)).ownerId, data.id, reportWindow(data)));

export const fetchTouchpoints = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listTouchpoints((await reader(context.userId)).ownerId));

export const fetchTouchpoint = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => getTouchpoint((await reader(context.userId)).ownerId, data));

export const saveTouchpoint = createServerFn({ method: "POST" })
  .validator((input: { id?: string; touch: TouchInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return data.id ? updateTouchpoint(access.ownerId, data.id, data.touch) : createTouchpoint(access.ownerId, data.touch);
  });

export const removeTouchpoint = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { deleted: false, error: access.error };
    return { deleted: await deleteTouchpoint(access.ownerId, data) };
  });

export const logDrop = createServerFn({ method: "POST" })
  .validator((input: { id: string; qty: number; placedOn: string; note: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await writer(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return addDrop(access.ownerId, data.id, data);
  });

export const chooseHost = createServerFn({ method: "POST" })
  .validator((host: string) => host)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => choosePlatformHost(context.userId, data));

export const publishHost = createServerFn({ method: "POST" })
  .validator((host: string) => host)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => addPlatformHost(context.userId, data));

export const retireHost = createServerFn({ method: "POST" })
  .validator((host: string) => host)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => removePlatformHost(context.userId, data));

export const fetchPlatform = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => platformOverview(context.userId));

export const savePlatformRole = createServerFn({ method: "POST" })
  .validator((input: { userId: string; role: PlatformRole }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => setPlatformRole(context.userId, data.userId, data.role));

export const sendInvite = createServerFn({ method: "POST" })
  .validator((input: { email: string; role: PlatformRole }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => createPlatformInvite(context.userId, data.email, data.role));

export const dropInvite = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => revokePlatformInvite(context.userId, data));

export const lookupInvite = createServerFn({ method: "GET" })
  .validator((token: string) => token)
  .handler(async ({ data }) => peekInvite(data));

export const takeInvite = createServerFn({ method: "POST" })
  .validator((token: string) => token)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => acceptInvite(context.userId, data));

export const claimHost = createServerFn({ method: "POST" })
  .validator((host: string) => host)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return claimDomain(access.ownerId, data);
  });

export const verifyHost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return verifyDomain(access.ownerId);
  });

export const clearHost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return clearDomain(access.ownerId);
  });

export const fetchSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await reader(context.userId);
    const settings = await getSettings(access.ownerId, context.userId);
    const studios = await listStudios(context.userId);
    return { ...settings, role: access.role, studios, studioId: access.ownerId };
  });

export const focusStudio = createServerFn({ method: "POST" })
  .validator((ownerId: string) => ownerId.slice(0, 80))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => setStudioFocus(context.userId, data));

export const updateSettings = createServerFn({ method: "POST" })
  .validator((input: { workspaceName: string; publicBase: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return saveSettings(access.ownerId, data);
  });

export const saveSummaryMail = createServerFn({ method: "POST" })
  .validator((input: { daily: boolean; weekly: boolean; weekday: number }) => ({
    daily: input.daily === true,
    weekly: input.weekly === true,
    weekday: input.weekday >= 1 && input.weekday <= 7 ? input.weekday : 1,
  }))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return saveDigest(access.ownerId, data);
  });

export const saveWorkspaceBrand = createServerFn({ method: "POST" })
  .validator((input: { design: Parameters<typeof saveBrand>[1]; apply: boolean }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    const saved = await saveBrand(access.ownerId, data.design);
    if ("error" in saved) return saved;
    if (!data.apply) return saved;
    const applied = await applyBrand(access.ownerId);
    if ("error" in applied) return applied;
    return { ...saved, updated: applied.updated };
  });

export const fetchKeys = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return [];
    return listKeys(access.ownerId);
  });

export const issueKey = createServerFn({ method: "POST" })
  .validator((input: { name: string; scopes: string[] }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    const scopes = parseScopes(data.scopes.join(","));
    return createKey(access.ownerId, data.name, scopes as Scope[]);
  });

export const dropKey = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { revoked: false, error: access.error };
    return { revoked: await revokeKey(access.ownerId, data) };
  });

export const fetchWebhooks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { hooks: [], deliveries: [] };
    return {
      hooks: (await listWebhooks(access.ownerId)).map((hook) => ({
        ...hook,
        secret: `${hook.secret.slice(0, 10)}…`,
      })),
      deliveries: await listDeliveries(access.ownerId),
    };
  });

export const saveWebhook = createServerFn({ method: "POST" })
  .validator((input: { url: string; events: string[] }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return createWebhook(access.ownerId, data.url, data.events);
  });

export const removeWebhook = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { deleted: false, error: access.error };
    return { deleted: await deleteWebhook(access.ownerId, data) };
  });

export const pingWebhook = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return testWebhook(access.ownerId, data);
  });

export const fetchGrants = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { grants: [], role: access.role };
    return { grants: await listGrants(access.ownerId), role: "owner" as const };
  });

export const saveGrant = createServerFn({ method: "POST" })
  .validator((input: { email: string; role: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { error: access.error };
    return inviteGrant(access.ownerId, data.email, data.role, access.email);
  });

export const dropGrant = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const access = await owner(context.userId);
    if ("error" in access && access.error) return { revoked: false, error: access.error };
    return revokeGrant(access.ownerId, data);
  });

export const fetchReads = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listReads(context.userId));

export const keepRead = createServerFn({ method: "POST" })
  .validator((text: string) => text)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => saveRead(context.userId, data));

export const dropRead = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => deleteRead(context.userId, data));

export function kindOrLink(value: string) {
  return isKind(value) ? value : "link";
}
