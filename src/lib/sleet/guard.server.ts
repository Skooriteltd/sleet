import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import { connectPinned, isBlockedAddress, webhookUrlIssue } from "./guard";

function isIpLiteral(host: string): boolean {
  return host.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(host);
}

/** HTTPS on 443, and the name must not resolve to a private or link-local address. */
export async function assertPublicWebhook(raw: string): Promise<string | null> {
  const issue = webhookUrlIssue(raw);
  if (issue) return issue;
  const host = new URL(raw.trim()).hostname.toLowerCase().replace(/\.$/, "");
  if (isIpLiteral(host)) return isBlockedAddress(host) ? "Webhook host is not a public address." : null;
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

async function readLimited(res: http.IncomingMessage, max = 65_536): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of res) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > max) {
      res.destroy();
      break;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function dial(
  pin: string,
  url: URL,
  init: { method: string; headers: Record<string, string>; body?: string; timeoutMs: number },
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    if (isBlockedAddress(pin)) {
      reject(new Error("private"));
      return;
    }
    const req = https.request(
      {
        host: pin,
        servername: url.hostname,
        method: init.method,
        path: `${url.pathname}${url.search}`,
        headers: { ...init.headers, host: url.host },
        timeout: init.timeoutMs,
      },
      (res) => {
        void readLimited(res).then((body) => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", (error) => reject(error));
    if (init.body) req.write(init.body);
    req.end();
  });
}

/** Resolve once, then connect to that address. A later DNS change cannot retarget the socket. */
export async function pinnedFetch(
  raw: string,
  init: { method?: string; headers?: Record<string, string>; body?: string; timeoutMs?: number } = {},
): Promise<{ status: number; body: string } | { error: string }> {
  const issue = webhookUrlIssue(raw);
  if (issue) return { error: issue };
  const url = new URL(raw.trim());
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  let addresses: string[] = [];
  if (isIpLiteral(host)) addresses = [host];
  else {
    try {
      const records = await lookup(host, { all: true, verbatim: true });
      addresses = records.map((record) => record.address);
    } catch {
      return { error: "Webhook host did not resolve." };
    }
  }
  try {
    return await connectPinned(addresses, (pin) =>
      dial(pin, url, {
        method: init.method ?? "GET",
        headers: init.headers ?? {},
        body: init.body,
        timeoutMs: init.timeoutMs ?? 5000,
      }),
    );
  } catch (error) {
    if (error instanceof Error && error.message === "timeout") return { error: "Timed out" };
    return { error: "Delivery failed" };
  }
}
