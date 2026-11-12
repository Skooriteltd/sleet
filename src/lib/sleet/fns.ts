import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import {
  addDrop,
  bulkLinks,
  codeStats,
  claimDomain,
  clearDomain,
  createCodeForUser,
  createKey,
  createTouchpoint,
  createWebhook,
  deleteCodeForUser,
  deleteTouchpoint,
  deleteWebhook,
  getCode,
  getSettings,
  getTouchpoint,
  listCodes,
  listScans,
  listDeliveries,
  listKeys,
  listTouchpoints,
  listWebhooks,
  overview,
  revokeKey,
  saveSettings,
  seedSample,
  setCodeStatus,
  updateCodeForUser,
  updateTouchpoint,
  verifyDomain,
  type TouchInput,
} from "./data.server";
import { testWebhook } from "./hooks.server";
import { isKind, parseScopes, type CodeInput, type CodeStatus, type Scope } from "./model";

export const fetchOverview = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .handler(async ({ context }) => overview(context.userId));

export const fetchCodes = createServerFn({ method: "GET" })
  .validator((input: { cursor?: string; q?: string } | undefined) => input ?? {})
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => listCodes(context.userId, { cursor: data.cursor, q: data.q, limit: 40 }));

export const fetchScans = createServerFn({ method: "POST" })
  .validator((input: { id: string; cursor?: string }) => input)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => listScans(context.userId, data.id, { cursor: data.cursor, limit: 40 }));

export const fetchCode = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .middleware([authMiddleware])
  .handler(async ({ context, data }) => {
    const code = await getCode(context.userId, data);
    if (!code) return null;
    const stats = await codeStats(context.userId, data);
    return { code, stats };
  });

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
