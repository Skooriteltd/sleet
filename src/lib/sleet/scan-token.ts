import { createHmac, timingSafeEqual } from "node:crypto";

export const SCAN_KINDS = ["review", "signup", "add_to_cart"] as const;
export type ScanKind = (typeof SCAN_KINDS)[number];

function pepper(): string {
  return process.env.BETTER_AUTH_SECRET || process.env.SLEET_TOKEN_SECRET || "sleet-scan-token-v1";
}

export function signScanToken(scanId: string): string {
  return createHmac("sha256", pepper()).update(`sleet-scan:v1:${scanId}`).digest("base64url").slice(0, 32);
}

export function scanTokenOk(scanId: string, token: string): boolean {
  if (!scanId || !token || token.length !== 32) return false;
  const expected = signScanToken(scanId);
  if (expected.length !== token.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(token));
}

export function attachScanToken(destination: string, scanId: string): string {
  const url = new URL(destination);
  url.searchParams.set("sleet_scan", `${scanId}.${signScanToken(scanId)}`);
  return url.toString();
}

export function isScanKind(value: string): value is ScanKind {
  return (SCAN_KINDS as readonly string[]).includes(value);
}
