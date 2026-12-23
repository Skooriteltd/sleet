import { createFileRoute } from "@tanstack/react-router";
import { auth } from "@/lib/auth/server";
import { trustedClientIp } from "@/lib/sleet/client-ip";
import { inviteOpen, studioReadiness, takeRateHit } from "@/lib/sleet/data.server";
import { isProductionRuntime, signupBucket, signupEmailFromBody, signupGate, signupOpen, SIGNUP_PACE } from "@/lib/sleet/runtime";

async function guardSignup(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.endsWith("/sign-up/email")) return null;
  const ready = studioReadiness();
  if (ready.production && ready.checks.some((check) => check.state === "blocked")) {
    return Response.json({ message: "This studio is not open yet." }, { status: 503 });
  }
  const ip = trustedClientIp(request.headers, {
    vercel: process.env.VERCEL === "1",
    trustProxy: process.env.SLEET_TRUST_PROXY === "1",
  });
  const pace = signupBucket(ip, isProductionRuntime());
  if (pace) {
    const hit = await takeRateHit(pace.bucket, pace.limit, SIGNUP_PACE.windowSeconds);
    if (!hit.ok) {
      return Response.json(
        { message: "Too many new accounts from this network. Try again later." },
        { status: 429, headers: { "retry-after": String(hit.retryAfter) } },
      );
    }
  }
  const open = signupOpen(process.env);
  if (open) return null;
  const email = signupEmailFromBody(request.headers.get("content-type") ?? "", await request.clone().text());
  const invited = Boolean(email && (await inviteOpen(email)));
  if (signupGate({ open, email, invited }) === "allow") return null;
  return Response.json({ message: "Signup is invite-only." }, { status: 403 });
}

export const Route = createFileRoute("/api/auth/$")({
  server: {
    handlers: {
      GET: ({ request }) => auth.handler(request),
      POST: async ({ request }) => {
        const blocked = await guardSignup(request);
        if (blocked) return blocked;
        return auth.handler(request);
      },
    },
  },
});
