import { lookup } from "node:dns/promises";
import { isBlockedAddress, webhookUrlIssue } from "./guard";

function isIpLiteral(host: string): boolean {
  return host.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(host);
}

/** HTTPS on 443, and the name must not resolve to a private or link-local address. */
export async function assertPublicWebhook(raw: string): Promise<string | null> {
  const issue = webhookUrlIssue(raw);
  if (issue) return issue;
  const host = new URL(raw.trim()).hostname.toLowerCase().replace(/\.$/, "");
  if (isIpLiteral(host)) return null;
  let records: { address: string }[];
  try {
    records = await lookup(host, { all: true, verbatim: true });
  } catch {
    return "Webhook host did not resolve.";
  }
  if (!records.length || records.some((record) => isBlockedAddress(record.address))) {
    return "Webhook host resolves to a private address.";
  }
  return null;
}
