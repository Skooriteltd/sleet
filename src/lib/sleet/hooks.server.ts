import { activeWebhooks, claimWebhookJobs, enqueueWebhookJob, finishWebhookJob, listWebhooks, recordDelivery, rescheduleWebhookJob, type WebhookRow } from "./data.server";
import { newId } from "./model";
import { webhookBackoffSeconds } from "./rules";
import { startWebhookWorker } from "./worker.server";

async function sign(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function deferAfterResponse(work: Promise<unknown>, request?: Request) {
  const safe = work.catch((error) => {
    console.error("[sleet] background", error);
  });
  const waitUntil = (request as (Request & { waitUntil?: (promise: Promise<unknown>) => void }) | undefined)?.waitUntil;
  if (typeof waitUntil === "function") {
    waitUntil(safe);
    return;
  }
  void safe;
}

async function deliver(userId: string, hook: WebhookRow, event: string, data: unknown): Promise<boolean> {
  const { assertPublicWebhook } = await import("./guard.server");
  const issue = await assertPublicWebhook(hook.url);
  if (issue) {
    await recordDelivery({ webhookId: hook.id, userId, event, ok: false, statusCode: null, detail: issue });
    return false;
  }
  const wrapped = data && typeof data === "object" && "id" in data && "data" in data ? (data as { id: unknown; data: unknown }) : null;
  const body = JSON.stringify({
    id: wrapped && typeof wrapped.id === "string" ? wrapped.id : newId("evt"),
    type: event,
    created_at: new Date().toISOString(),
    data: wrapped ? wrapped.data : data,
  });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 5000);
  try {
    const signature = await sign(hook.secret, body);
    const res = await fetch(hook.url, {
      method: "POST",
      redirect: "manual",
      headers: {
        "content-type": "application/json",
        "x-sleet-event": event,
        "x-sleet-signature": `sha256=${signature}`,
      },
      body,
      signal: ctrl.signal,
    });
    if (res.status >= 300 && res.status < 400) {
      await recordDelivery({
        webhookId: hook.id,
        userId,
        event,
        ok: false,
        statusCode: res.status,
        detail: "Redirects are not followed.",
      });
      return false;
    }
    await recordDelivery({
      webhookId: hook.id,
      userId,
      event,
      ok: res.ok,
      statusCode: res.status,
      detail: res.ok ? "Delivered" : `HTTP ${res.status}`,
    });
    return res.ok;
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "AbortError";
    await recordDelivery({
      webhookId: hook.id,
      userId,
      event,
      ok: false,
      statusCode: null,
      detail: timedOut ? "Timed out" : "Delivery failed",
    });
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function drainWebhookJobs(limit = 4) {
  const jobs = await claimWebhookJobs(limit);
  for (const job of jobs) {
    const hooks = await activeWebhooks(job.userId, job.event);
    const results = await Promise.all(hooks.map((hook) => deliver(job.userId, hook, job.event, job.payload)));
    const failed = hooks.length > 0 && results.some((ok) => !ok);
    if (!failed) {
      await finishWebhookJob(job.id);
      continue;
    }
    const delay = webhookBackoffSeconds(job.attempts);
    if (delay == null) await finishWebhookJob(job.id);
    else await rescheduleWebhookJob(job.id, delay);
  }
}

export async function emitEvent(
  userId: string,
  event: "scan.recorded" | "code.expired" | "scan.converted",
  data: unknown,
  request?: Request,
) {
  const hooks = await activeWebhooks(userId, event);
  if (!hooks.length) return;
  try {
    await enqueueWebhookJob(userId, event, { id: newId("evt"), data });
    deferAfterResponse(drainWebhookJobs(4), request);
  } catch (error) {
    console.error("[sleet] webhook enqueue", error);
  }
}

export async function testWebhook(userId: string, id: string) {
  const hook = (await listWebhooks(userId)).find((item) => item.id === id);
  if (!hook) return { error: "Webhook not found." };
  await deliver(userId, hook, "webhook.test", { ok: true });
  return { ok: true };
}

startWebhookWorker();

