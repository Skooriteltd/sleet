import { timingSafeEqual } from "node:crypto";

/** Vercel Cron sends x-vercel-cron. Trust it only on Vercel. A bearer secret still works everywhere. */
export function cronRequestAllowed(input: {
  authorization: string | null;
  vercelCron: string | null;
  onVercel: boolean;
  secret: string | undefined;
}): boolean {
  if (input.onVercel && input.vercelCron === "1") return true;
  const expected = input.secret ?? "";
  const header = input.authorization ?? "";
  const got = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}
