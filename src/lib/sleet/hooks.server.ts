import { activeWebhooks, claimWebhookJobs, enqueueWebhookJob, finishWebhookJob, listWebhooks, markWebhookProgress, recordDelivery, type WebhookRow } from "./data.server";
import { pinnedFetch } from "./guard.server";
import { newId } from "./model";
import { deliveredHookIds, pendingWebhookIds, webhookBackoffSeconds, webhookEnvelope, withDelivered } from "./rules";
import { webhookSignature } from "./sign";
import { startWebhookWorker } from "./worker.server";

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
  const { body } = webhookEnvelope(event, data, new Date().toISOString(), newId("evt"));
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = await webhookSignature(hook.secret, timestamp, body);
  const result = await pinnedFetch(hook.url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-sleet-event": event,
      "x-sleet-timestamp": timestamp,
      "x-sleet-signature": `sha256=${signature}`,
    },
    body,
    timeoutMs: 5000,
  });
  if ("error" in result) {
    await recordDelivery({ webhookId: hook.id, userId, event, ok: false, statusCode: null, detail: result.error });
    return false;
  }
  if (result.status >= 300 && result.status < 400) {
    await recordDelivery({
      webhookId: hook.id,
      userId,
      event,
      ok: false,
      statusCode: result.status,
      detail: "Redirects are not followed.",
    });
    return false;
  }
  const ok = result.status >= 200 && result.status < 300;
  await recordDelivery({
    webhookId: hook.id,
    userId,
    event,
    ok,
    statusCode: result.status,
    detail: ok ? "Delivered" : `HTTP ${result.status}`,
  });
  return ok;
}

export async function drainWebhookJobs(limit = 4) {
  const jobs = await claimWebhookJobs(limit);
  for (const job of jobs) {
    const hooks = await activeWebhooks(job.userId, job.event);
    const already = deliveredHookIds(job.payload);
    const pending = new Set(pendingWebhookIds(hooks.map((hook) => hook.id), already));
    const due = hooks.filter((hook) => pending.has(hook.id));
    if (!due.length) {
      await finishWebhookJob(job.id);
      continue;
    }
    const results = await Promise.all(due.map(async (hook) => ({ id: hook.id, ok: await deliver(job.userId, hook, job.event, job.payload) })));
    const accepted = [...already, ...results.filter((row) => row.ok).map((row) => row.id)];
    if (results.every((row) => row.ok)) {
      await finishWebhookJob(job.id);
      continue;
    }
    const delay = webhookBackoffSeconds(job.attempts);
    if (delay == null) {
      await finishWebhookJob(job.id);
      continue;
    }
    await markWebhookProgress(job.id, withDelivered(job.payload, accepted), delay);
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
