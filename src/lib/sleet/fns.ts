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
  seedSample,
  setCodeStatus,
  updateCodeForUser,
  updateTouchpoint,
  verifyDomain,
  type TouchInput,
} from "./data.server";
import { type CampaignInput } from "./campaign";
import { acceptInvite, createPlatformInvite, peekInvite, platformOverview, revokePlatformInvite, setPlatformRole } from "./platform.server";
import { type PlatformRole } from "./platform";
import { testWebhook } from "./hooks.server";
import { isKind, parseScopes, type CodeInput, type CodeStatus, type Scope } from "./model";
import { reportWindow, windowBounds } from "./window";

export const fetchOverview = createServerFn({ method: "GET" })
  .validator((input: { preset?: string; from?: string; to?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => overview(context.userId, reportWindow(data)));

export const fetchCodes = createServerFn({ method: "GET" })
  .validator((input: { cursor?: string; q?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => listCodes(context.userId, { cursor: data.cursor, q: data.q, limit: 40 }));

export const fetchScans = createServerFn({ method: "POST" })
  .validator((input: { id: string; cursor?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const span = data.from && data.to ? reportWindow({ preset: "custom", from: data.from, to: data.to }) : null;
    const bounds = span ? windowBounds(span) : { start: null, end: null };
    return listScans(context.userId, data.id, { cursor: data.cursor, limit: 40, start: bounds.start, end: bounds.end });
  });

export const fetchCode = createServerFn({ method: "POST" })
  .validator((input: { id: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const code = await getCode(context.userId, data.id);
    if (!code) return null;
    const [stats, latest] = await Promise.all([
      codeStats(context.userId, data.id, reportWindow(data)),
      latestScan(context.userId, data.id),
    ]);
    return { code, stats, latest };
  });

export const closeLatestVisit = createServerFn({ method: "POST" })
  .validator((input: { id: string; kind: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => closeLatest(context.userId, data.id, data.kind));

export const downloadScans = createServerFn({ method: "POST" })
  .validator((input: { codeId?: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => exportScans(context.userId, reportWindow(data), data.codeId || null));

export const fetchShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => liveShare(context.userId, data.subject, data.id));

export const createShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => openShare(context.userId, data.subject, data.id));

export const dropShare = createServerFn({ method: "POST" })
  .validator((input: { subject: string; id: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => revokeShare(context.userId, data.subject, data.id));

export const readPublicReport = createServerFn({ method: "GET" })
  .validator((token: string) => token)
  .handler(async ({ data }) => publicReport(data));

export const createCode = createServerFn({ method: "POST" })
  .validator((input: CodeInput) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => createCodeForUser(context.userId, data));

export const updateCode = createServerFn({ method: "POST" })
  .validator((input: { id: string; code: CodeInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => updateCodeForUser(context.userId, data.id, data.code));

export const changeStatus = createServerFn({ method: "POST" })
  .validator((input: { id: string; status: CodeStatus }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => setCodeStatus(context.userId, data.id, data.status));

export const removeCode = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => ({ deleted: await deleteCodeForUser(context.userId, data) }));

export const importLinks = createServerFn({ method: "POST" })
  .validator((urls: string[]) => urls.slice(0, 25))
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => bulkLinks(context.userId, data));

export const loadSample = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => seedSample(context.userId));

export const fetchCampaigns = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listCampaigns(context.userId));

export const fetchCampaign = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => getCampaign(context.userId, data));

export const saveCampaign = createServerFn({ method: "POST" })
  .validator((input: { id?: string; campaign: CampaignInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) =>
    data.id ? updateCampaign(context.userId, data.id, data.campaign) : createCampaign(context.userId, data.campaign),
  );

export const removeCampaign = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => deleteCampaign(context.userId, data));

export const fetchCampaignAnalytics = createServerFn({ method: "POST" })
  .validator((input: { id: string; preset?: string; from?: string; to?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => campaignStats(context.userId, data.id, reportWindow(data)));

export const fetchTouchpoints = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listTouchpoints(context.userId));

export const fetchTouchpoint = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => getTouchpoint(context.userId, data));

export const saveTouchpoint = createServerFn({ method: "POST" })
  .validator((input: { id?: string; touch: TouchInput }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) =>
    data.id ? updateTouchpoint(context.userId, data.id, data.touch) : createTouchpoint(context.userId, data.touch),
  );

export const removeTouchpoint = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => ({ deleted: await deleteTouchpoint(context.userId, data) }));

export const logDrop = createServerFn({ method: "POST" })
  .validator((input: { id: string; qty: number; placedOn: string; note: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => addDrop(context.userId, data.id, data));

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
  .handler(async ({ context, data }) => claimDomain(context.userId, data));

export const verifyHost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => verifyDomain(context.userId));

export const clearHost = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => clearDomain(context.userId));

export const fetchSettings = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => getSettings(context.userId));

export const updateSettings = createServerFn({ method: "POST" })
  .validator((input: { workspaceName: string; publicBase: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => saveSettings(context.userId, data));

export const fetchKeys = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => listKeys(context.userId));

export const issueKey = createServerFn({ method: "POST" })
  .validator((input: { name: string; scopes: string[] }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const scopes = parseScopes(data.scopes.join(","));
    return createKey(context.userId, data.name, scopes as Scope[]);
  });

export const dropKey = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => ({ revoked: await revokeKey(context.userId, data) }));

export const fetchWebhooks = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => ({
    hooks: (await listWebhooks(context.userId)).map((hook) => ({
      ...hook,
      secret: `${hook.secret.slice(0, 10)}…`,
    })),
    deliveries: await listDeliveries(context.userId),
  }));

export const saveWebhook = createServerFn({ method: "POST" })
  .validator((input: { url: string; events: string[] }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => createWebhook(context.userId, data.url, data.events));

export const removeWebhook = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => ({ deleted: await deleteWebhook(context.userId, data) }));

export const pingWebhook = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => testWebhook(context.userId, data));

export function kindOrLink(value: string) {
  return isKind(value) ? value : "link";
}
