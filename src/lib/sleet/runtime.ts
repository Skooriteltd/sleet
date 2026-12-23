/** Production is a Vercel production deploy, or any non-Vercel process running as production. */
export function isProductionRuntime(env: Record<string, string | undefined> = process.env): boolean {
  if (env.VERCEL_ENV === "production") return true;
  if (!env.VERCEL && env.NODE_ENV === "production") return true;
  return false;
}

const DEV_SECRET = "sleet-dev-secret-not-a-production-key";

/** Scan tokens, host proofs, and fingerprints. Production refuses a missing or short secret. */
export function signingSecret(env: Record<string, string | undefined> = process.env): string {
  const secret = env.BETTER_AUTH_SECRET?.trim() ?? "";
  if (Buffer.byteLength(secret) >= 32) return secret;
  if (isProductionRuntime(env)) {
    throw new Error("BETTER_AUTH_SECRET must be at least 32 bytes in production.");
  }
  return DEV_SECRET;
}

/** Accounts are open unless `SLEET_OPEN_SIGNUP=0`. An invite is how you close the door, not how you open it. */
export function signupOpen(env: { SLEET_OPEN_SIGNUP?: string } = {}): boolean {
  return env.SLEET_OPEN_SIGNUP !== "0";
}

/** Email from a sign-up body. Null means the body could not be read. */
export function signupEmailFromBody(contentType: string, raw: string): string | null {
  const type = contentType.toLowerCase();
  try {
    if (type.includes("application/x-www-form-urlencoded")) {
      const email = new URLSearchParams(raw).get("email");
      return typeof email === "string" ? email.trim().toLowerCase() : "";
    }
    const body = JSON.parse(raw) as { email?: unknown };
    return typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  } catch {
    return null;
  }
}

/** Closed signup allows only an invited email. A body we cannot read is denied. */
export function signupGate(input: { open: boolean; email: string | null; invited: boolean }): "allow" | "deny" {
  if (input.open) return "allow";
  if (input.email && input.invited) return "allow";
  return "deny";
}

export function retentionDays(env: Record<string, string | undefined> = process.env): number {
  const raw = env.SLEET_SCAN_RETENTION_DAYS;
  if (raw == null || raw.trim() === "") return 180;
  const days = Number(raw);
  if (!Number.isInteger(days) || days < 30 || days > 730) return 180;
  return days;
}

export function ledgerLine(days: number): string {
  return `Device, language, country, and the referrer path are kept for ${days} days. A keyed hash is kept so a return visit is not counted as a new person. The network address is not stored. The destination can see sleet_scan.`;
}

/** Drop the query and fragment. Store the origin and path only. */
export function referrerPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed);
    return `${url.origin}${url.pathname}`.slice(0, 300);
  } catch {
    return trimmed.split("#")[0]?.split("?")[0]?.slice(0, 300) ?? "";
  }
}

export function idempotencyKeyIssue(value: string): string | null {
  if (!value) return null;
  if (value.length > 128 || !/^[\x21-\x7E]+$/.test(value)) {
    return "Idempotency-Key must be printable ASCII, 128 characters or fewer.";
  }
  return null;
}

export function idempotencyDecision(prior: { hash: string } | null, hash: string): "fresh" | "replay" | "conflict" {
  if (!prior) return "fresh";
  return prior.hash === hash ? "replay" : "conflict";
}

/** A free studio, bounded so one account cannot fill the database. */
export const STUDIO_LIMITS = {
  symbols: 200,
  campaigns: 40,
  placements: 40,
  webhooks: 10,
  keys: 10,
  people: 20,
} as const;

export const SIGNUP_PACE = { limit: 8, windowSeconds: 3600, globalLimit: 30 } as const;

/** Per network when the platform gives an address. One shared pace in production when it does not. */
export function signupBucket(ip: string | null, production: boolean): { bucket: string; limit: number } | null {
  if (ip) return { bucket: `signup:${ip}`, limit: SIGNUP_PACE.limit };
  if (production) return { bucket: "signup:global", limit: SIGNUP_PACE.globalLimit };
  return null;
}

export function mailReady(env: { RESEND_API_KEY?: string; SLEET_MAIL_FROM?: string }): boolean {
  return (env.RESEND_API_KEY?.trim().length ?? 0) >= 8 && (env.SLEET_MAIL_FROM ?? "").includes("@");
}

export function addressReady(env: { VERCEL?: string; SLEET_TRUST_PROXY?: string }): boolean {
  return env.VERCEL === "1" || env.SLEET_TRUST_PROXY === "1";
}

export function overStudioLimit(count: number, adding: number, limit: number): boolean {
  return count + adding > limit;
}

export function studioLimitMessage(noun: string, limit: number, verb = "Delete"): string {
  return `This studio holds ${limit} ${noun}. ${verb} one to add another.`;
}

export type ReadyState = "ready" | "dev" | "blocked";

export type ReadyCheck = { id: string; label: string; state: ReadyState; detail: string };

/** What has to be true before production traffic. Values of secrets are never included. */
export function productionChecks(
  env: Record<string, string | undefined>,
  database: "neon" | "pglite",
): ReadyCheck[] {
  const production = isProductionRuntime(env);
  const secretOk = Buffer.byteLength(env.BETTER_AUTH_SECRET?.trim() ?? "") >= 32;
  const cronOk = (env.CRON_SECRET?.trim() ?? "").length >= 16;
  const open = signupOpen(env);
  const dbOk = database === "neon";
  const mail = mailReady(env);
  const address = addressReady(env);
  const gate = (ok: boolean): ReadyState => (ok ? "ready" : production ? "blocked" : "dev");
  return [
    {
      id: "secret",
      label: "Signing secret",
      state: gate(secretOk),
      detail: secretOk ? "At least 32 bytes." : "Production needs at least 32 bytes.",
    },
    {
      id: "cron",
      label: "Cron secret",
      state: gate(cronOk),
      detail: cronOk ? "Bearer secret is set." : "Set CRON_SECRET. Retention and webhooks will not run without it.",
    },
    {
      id: "signup",
      label: "Signup",
      state: open ? "ready" : "dev",
      detail: open ? "Anyone can create a studio. No charge, and each studio is capped." : "Invite-only. SLEET_OPEN_SIGNUP=0.",
    },
    {
      id: "mail",
      label: "Mail",
      state: gate(mail),
      detail: mail
        ? "Resend is set. A new email account must confirm the address, and a forgotten password can be reset."
        : "Set RESEND_API_KEY and SLEET_MAIL_FROM. Without them a forgotten password cannot be recovered.",
    },
    {
      id: "address",
      label: "Client address",
      state: gate(address),
      detail: address
        ? "Signup is paced per network."
        : "Set the app on Vercel, or SLEET_TRUST_PROXY=1 behind a proxy that sets x-real-ip. Until then production signup shares one pace.",
    },
    {
      id: "retention",
      label: "Scan retention",
      state: "ready",
      detail: `${retentionDays(env)} days for visit rows. Daily scan totals stay, so a window still adds up after the rows are gone.`,
    },
    {
      id: "database",
      label: "Database",
      state: gate(dbOk),
      detail: dbOk ? "Postgres." : "Embedded preview database. Production needs DATABASE_URL.",
    },
  ];
}
