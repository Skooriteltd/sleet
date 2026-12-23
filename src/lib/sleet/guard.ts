/** True for loopback, private, link-local, CGNAT, multicast, and unparseable literals. */
export function isBlockedAddress(address: string): boolean {
  const ip = address.trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!ip) return true;
  if (ip.includes(":")) return blockedV6(ip);
  return blockedV4(ip);
}

function blockedV4(ip: string): boolean {
  const parts = ip.split(".");
  if (parts.length !== 4) return true;
  const nums = parts.map((part) => Number(part));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const a = nums[0] ?? 0;
  const b = nums[1] ?? 0;
  const c = nums[2] ?? 0;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 192 && b === 0 && c === 2) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true;
  return false;
}

function blockedV6(ip: string): boolean {
  if (ip === "::" || ip === "::1") return true;
  const dotted = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (dotted?.[1]) return blockedV4(dotted[1]);
  const hex = expandV6(ip);
  if (!hex) return true;
  const first = Number.parseInt(hex.slice(0, 4), 16);
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if (hex.startsWith("00000000000000000000ffff")) {
    const v4 = [0, 1, 2, 3].map((i) => Number.parseInt(hex.slice(24 + i * 2, 26 + i * 2), 16)).join(".");
    return blockedV4(v4);
  }
  return false;
}

function expandV6(ip: string): string | null {
  if (ip.split("::").length > 2) return null;
  const halves = ip.split("::");
  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];
  const missing = 8 - left.length - right.length;
  if (ip.includes("::") && missing < 1) return null;
  const groups = ip.includes("::") ? [...left, ...Array(missing).fill("0"), ...right] : left;
  if (groups.length !== 8 || groups.some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return null;
  return groups.map((group) => group.padStart(4, "0")).join("");
}

/** Fast reject before DNS. Null means the URL is shaped like a public https endpoint. */
export function webhookUrlIssue(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return "Webhook URL must be https.";
  }
  if (url.protocol !== "https:") return "Webhook URL must be https.";
  if (url.username || url.password) return "Webhook URL cannot include credentials.";
  if (url.port && url.port !== "443") return "Webhook URL must use port 443.";
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return "Webhook host is not public.";
  }
  if (host === "metadata.google.internal" || host === "metadata.google.com") return "Webhook host is not public.";
  if (host.includes(":") || /^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    if (isBlockedAddress(host)) return "Webhook host is not a public address.";
  }
  return null;
}

/** The address to dial. A mixed public/private set is refused so the connector is never handed a private target. */
export function pinAddress(addresses: string[]): { pin: string } | { error: string } {
  if (!addresses.length) return { error: "Webhook host did not resolve." };
  if (addresses.some((address) => isBlockedAddress(address))) {
    return { error: "Webhook host resolves to a private address." };
  }
  const pin = addresses[0];
  if (!pin || isBlockedAddress(pin)) return { error: "Webhook host resolves to a private address." };
  return { pin };
}

export async function connectPinned(
  addresses: string[],
  connect: (ip: string) => Promise<{ status: number; body: string }>,
): Promise<{ status: number; body: string } | { error: string }> {
  const chosen = pinAddress(addresses);
  if ("error" in chosen) return chosen;
  if (isBlockedAddress(chosen.pin)) return { error: "Webhook host resolves to a private address." };
  return connect(chosen.pin);
}
