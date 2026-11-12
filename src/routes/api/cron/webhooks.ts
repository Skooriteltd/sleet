import { createFileRoute } from "@tanstack/react-router";
import { env } from "@/lib/env.server";
import { cronRequestAllowed } from "@/lib/sleet/cron";
import { runWebhookWorkerTick, startWebhookWorker } from "@/lib/sleet/worker.server";

function authorized(request: Request): boolean {
  return cronRequestAllowed({
    authorization: request.headers.get("authorization"),
    vercelCron: request.headers.get("x-vercel-cron"),
    onVercel: process.env.VERCEL === "1",
    secret: env("CRON_SECRET") ?? env("BETTER_AUTH_SECRET"),
  });
}

async function handle({ request }: { request: Request }) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  startWebhookWorker();
  await runWebhookWorkerTick();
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
