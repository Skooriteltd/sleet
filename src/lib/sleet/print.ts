import { GS1_LINK_TYPES } from "./gs1.ts";
import { symbolPath, type Kind } from "./model.ts";

export type PrintMark = {
  ready: boolean;
  title: "Print ready" | "Not for print";
  reason: string;
};

export function printMark(input: { tracked: boolean; domainStatus: string; margin?: number }): PrintMark {
  if (!input.tracked) {
    return {
      ready: false,
      title: "Not for print",
      reason: "This symbol is static. The content is in the ink and cannot be changed later.",
    };
  }
  if (input.domainStatus === "pending") {
    return {
      ready: false,
      title: "Not for print",
      reason: "The host is pending. Finish the check before this file goes to press.",
    };
  }
  if (input.domainStatus !== "verified" && input.domainStatus !== "platform") {
    return {
      ready: false,
      title: "Not for print",
      reason: "No print host yet. Claim one under Developers.",
    };
  }
  if ((input.margin ?? 4) < 4) {
    return {
      ready: false,
      title: "Not for print",
      reason: "The quiet zone is under 4 modules.",
    };
  }
  if (input.domainStatus === "verified") {
    return { ready: true, title: "Print ready", reason: "The file encodes your hostname." };
  }
  return { ready: true, title: "Print ready", reason: "The file encodes a Sleet hostname." };
}

export function printSheet(input: {
  name: string;
  mark: PrintMark;
  inked: string;
  path: string;
  gtin: string;
  lot: string;
  serial: string;
  lines: { label: string; value: string }[];
}): string {
  const rows = [
    "Sleet printer packet",
    `Name: ${input.name}`,
    `Status: ${input.mark.title}`,
    `Reason: ${input.mark.reason}`,
    "",
    "Inked:",
    input.inked,
    "",
  ];
  if (input.path) rows.push("Path:", input.path, "");
  if (input.gtin) {
    rows.push(`GTIN: ${input.gtin}`);
    if (input.lot) rows.push(`Lot: ${input.lot}`);
    if (input.serial) rows.push(`Serial: ${input.serial}`);
    rows.push("");
  }
  rows.push("Rules in force");
  for (const line of input.lines) rows.push(`${line.label}: ${line.value}`);
  rows.push("");
  return rows.join("\n");
}

export function marketRuleLabel(rule: { linkType: string; lang: string; region: string }): string {
  const typed = GS1_LINK_TYPES.find((item) => item.id === rule.linkType)?.label;
  const where = [rule.lang, rule.region].filter(Boolean).join("-");
  if (typed) return where ? `${typed} · ${where}` : typed;
  return where ? `Market · ${where}` : "Default market";
}

export function ruleLines(code: {
  destination: string;
  kind: string;
  gtin: string;
  gs1Lot: string;
  gs1Serial: string;
  routes: { linkType: string; lang: string; region: string; url: string }[];
  iosUrl: string;
  androidUrl: string;
  desktopUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  activeFrom: string | null;
  expiresAt: string | null;
  hasPassword: boolean;
  touchpointName: string | null;
  tags: string;
}): { label: string; value: string }[] {
  const lines = [{ label: "Destination", value: code.destination || "None" }];
  if (code.kind === "gs1") lines.push({ label: "GTIN", value: code.gtin || "Missing" });
  if (code.gs1Lot) lines.push({ label: "Lot", value: code.gs1Lot });
  if (code.gs1Serial) lines.push({ label: "Serial", value: code.gs1Serial });
  for (const rule of code.routes) lines.push({ label: marketRuleLabel(rule), value: rule.url });
  if (code.iosUrl) lines.push({ label: "iOS", value: code.iosUrl });
  if (code.androidUrl) lines.push({ label: "Android", value: code.androidUrl });
  if (code.desktopUrl) lines.push({ label: "Desktop", value: code.desktopUrl });
  const utm = [code.utmSource, code.utmMedium, code.utmCampaign].filter(Boolean).join(" / ") || "None";
  lines.push({ label: "UTM", value: utm });
  lines.push({ label: "Opens", value: code.activeFrom ? new Date(code.activeFrom).toLocaleString() : "Immediately" });
  lines.push({ label: "Expires", value: code.expiresAt ? new Date(code.expiresAt).toLocaleString() : "Never" });
  lines.push({ label: "Gate", value: code.hasPassword ? "Password required" : "Open" });
  lines.push({ label: "Placement", value: code.touchpointName ?? "Unassigned" });
  lines.push({ label: "Tags", value: code.tags || "None" });
  return lines;
}

export function splitPrintRun<T extends { id: string; name: string; tracked: boolean; design?: { margin: number } }>(
  codes: T[],
  domainStatus: string,
) {
  const ready: (T & { mark: PrintMark })[] = [];
  const held: (T & { mark: PrintMark })[] = [];
  for (const code of codes) {
    const mark = printMark({ tracked: code.tracked, domainStatus, margin: code.design?.margin });
    if (mark.ready) ready.push({ ...code, mark });
    else held.push({ ...code, mark });
  }
  return { ready, held };
}

export function packetBase(slug: string, used: Set<string>): string {
  const clean = slug.toLowerCase().replace(/[^a-z0-9-]+/g, "") || "symbol";
  let name = clean;
  let n = 2;
  while (used.has(name)) {
    name = `${clean}-${n}`;
    n += 1;
  }
  used.add(name);
  return name;
}

/** Ready files only. Held symbols are named, never given a URL. */
export function runManifest(input: {
  placement: string;
  host: string;
  ready: { name: string; path: string }[];
  held: { name: string; reason: string }[];
}): string {
  const rows = [
    "Sleet print run",
    `Placement: ${input.placement}`,
    `Host: ${input.host}`,
    `Ready: ${input.ready.length}`,
    `Held back: ${input.held.length}`,
    "",
    "Ready",
  ];
  for (const code of input.ready) rows.push(`${code.name}: ${input.host}${code.path}`);
  rows.push("", "Held back");
  if (input.held.length === 0) rows.push("None");
  for (const code of input.held) rows.push(`${code.name}: ${code.reason}`);
  rows.push("");
  return rows.join("\n");
}

/** Images are included only when the file may be inked: a verified host, or a static payload. */
export function packetImages(input: { tracked: boolean; domainStatus: string; margin?: number }): boolean {
  const mark = printMark(input);
  return mark.ready || !input.tracked;
}

export function inkedUrl(host: string, code: { kind: Kind; slug: string; gtin?: string; gs1Lot?: string; gs1Serial?: string }): string {
  return `${host.replace(/\/$/, "")}${symbolPath(code)}`;
}

/** A tracked file is served only when it can encode a verified host. A static file is the payload itself. */
export function pressDownload(input: { tracked: boolean; domainStatus: string; host: string; margin?: number }):
  | { serve: false; reason: string }
  | { serve: true; header: "ready" | "static"; reason: string } {
  const status = !input.host
    ? input.domainStatus === "pending" ? "pending" : "none"
    : input.domainStatus === "verified" || input.domainStatus === "platform"
      ? input.domainStatus
      : "platform";
  const mark = printMark({ tracked: input.tracked, domainStatus: status, margin: input.margin });
  if (input.tracked && !mark.ready) return { serve: false, reason: mark.reason };
  return { serve: true, header: mark.ready ? "ready" : "static", reason: mark.reason };
}

export function crc32(data: Uint8Array): number {
  let crc = ~0;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i += 1) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return ~crc >>> 0;
}

/** One uncompressed zip. Names must be plain file names. */
export function storeZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [];
  const centrals: Uint8Array[] = [];
  let offset = 0;
  for (const file of files) {
    const name = new TextEncoder().encode(file.name);
    const crc = crc32(file.data);
    const local = new Uint8Array(30 + name.length);
    const view = new DataView(local.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(8, 0, true);
    view.setUint32(14, crc, true);
    view.setUint32(18, file.data.length, true);
    view.setUint32(22, file.data.length, true);
    view.setUint16(26, name.length, true);
    local.set(name, 30);
    parts.push(local, file.data);
    const central = new Uint8Array(46 + name.length);
    const directory = new DataView(central.buffer);
    directory.setUint32(0, 0x02014b50, true);
    directory.setUint16(4, 20, true);
    directory.setUint16(6, 20, true);
    directory.setUint32(16, crc, true);
    directory.setUint32(20, file.data.length, true);
    directory.setUint32(24, file.data.length, true);
    directory.setUint16(28, name.length, true);
    directory.setUint32(42, offset, true);
    central.set(name, 46);
    centrals.push(central);
    offset += local.length + file.data.length;
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const tail = new DataView(end.buffer);
  tail.setUint32(0, 0x06054b50, true);
  tail.setUint16(8, files.length, true);
  tail.setUint16(10, files.length, true);
  tail.setUint32(12, centralSize, true);
  tail.setUint32(16, offset, true);
  const total = offset + centralSize + end.length;
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const part of [...parts, ...centrals, end]) {
    out.set(part, cursor);
    cursor += part.length;
  }
  return out;
}
