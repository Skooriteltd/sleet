import { timingSafeEqual } from "node:crypto";

/** Only a bearer CRON_SECRET. The x-vercel-cron header is not proof. */
export function cronRequestAllowed(input: { authorization: string | null; secret: string | undefined }): boolean {
  const expected = input.secret ?? "";
  const header = input.authorization ?? "";
  const got = header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}