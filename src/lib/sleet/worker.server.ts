const slot = globalThis as typeof globalThis & {
  __sleetWebhookTimer?: ReturnType<typeof setInterval>;
  __sleetWebhookRunning?: boolean;
};

export async function runWebhookWorkerTick() {
  if (slot.__sleetWebhookRunning) return;
  slot.__sleetWebhookRunning = true;
  try {
    const { drainWebhookJobs } = await import("./hooks.server");
    await drainWebhookJobs(8);
  } catch (error) {
    console.error("[sleet] webhook worker", error);
  } finally {
    slot.__sleetWebhookRunning = false;
  }
}

/** Retry due deliveries on a long-lived server. Serverless isolates also drain on each scan and on /api/cron/webhooks. */
export function startWebhookWorker() {
  if (process.env.SLEET_DISABLE_WORKER === "1" || slot.__sleetWebhookTimer) return;
  const timer = setInterval(() => {
    void runWebhookWorkerTick();
  }, 20_000);
  timer.unref?.();
  slot.__sleetWebhookTimer = timer;
  void runWebhookWorkerTick();
}
