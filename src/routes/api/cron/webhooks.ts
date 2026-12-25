import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { cronRequestAllowed } from "@/lib/sleet/cron";
import { sendDueDigests } from "@/lib/sleet/digest.server";
import { purgeExpiredScans } from "@/lib/sleet/data.server";
import { runWebhookWorkerTick, startWebhookWorker } from "@/lib/sleet/worker.server";

function authorized(request: Request): boolean {
  return cronRequestAllowed({
    authorization: request.headers.get("authorization"),
    secret: env("CRON_SECRET"),
  });
}

async function handle({ request }: { request: Request }) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  startWebhookWorker();
  await runWebhookWorkerTick();
  await purgeExpiredScans();
  try {
    await sendDueDigests();
  } catch (error) {
    console.error("[sleet] digest", error);
  }
  return Response.json({ ok: true });
}

export const Route = createFileRoute("/api/cron/webhooks")({
  server: {
    handlers: {
      GET: handle,
      POST: handle,
    },
  },
});
