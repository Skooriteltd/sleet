export const GS1_LINK_TYPES = [
  { id: "gs1:pip", label: "Product page" },
  { id: "gs1:instructions", label: "Instructions" },
  { id: "gs1:certificationInfo", label: "Certification" },
  { id: "gs1:dpp", label: "Product passport" },
] as const;

const LINK_ALIAS: Record<string, string> = {
  "gs1:pip": "gs1:pip",
  pip: "gs1:pip",
  "https://gs1.org/voc/pip": "gs1:pip",
  "gs1:instructions": "gs1:instructions",
  instructions: "gs1:instructions",
  "https://gs1.org/voc/instructions": "gs1:instructions",
  "gs1:certificationinfo": "gs1:certificationInfo",
  "https://gs1.org/voc/certificationinfo": "gs1:certificationInfo",
  "gs1:dpp": "gs1:dpp",
  dpp: "gs1:dpp",
  "https://gs1.org/voc/dpp": "gs1:dpp",
};

const VOC: Record<string, string> = {
  "gs1:pip": "https://gs1.org/voc/pip",
  "gs1:instructions": "https://gs1.org/voc/instructions",
  "gs1:certificationInfo": "https://gs1.org/voc/certificationInfo",
  "gs1:dpp": "https://gs1.org/voc/dpp",
};

export function canonicalLinkType(value: string): string {
  return LINK_ALIAS[value.trim().toLowerCase()] ?? LINK_ALIAS[value.trim()] ?? "";
}

export function linkTypeVoc(type: string): string {
  return VOC[type] ?? type;
}

export function gtinCheckDigit(body13: string): number {
  let sum = 0;
  for (let i = 0; i < 13; i += 1) sum += Number(body13[i]) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/** Returns a 14-digit GTIN, or empty when the check digit or length is wrong. */
export function normalizeGtin(value: string): string {
  const digits = value.replace(/\s/g, "");
  if (!/^\d{8}$|^\d{12}$|^\d{13}$|^\d{14}$/.test(digits)) return "";
  const padded = digits.padStart(14, "0");
  return gtinCheckDigit(padded.slice(0, 13)) === Number(padded[13]) ? padded : "";
}

const QUALIFIER = /^[\x21-\x7E]{1,20}$/;

/** GS1 AI value for lot (10) and serial (21). Printable ASCII, no slash or space, 1–20. */
export function qualifierOk(value: string): boolean {
  return QUALIFIER.test(value) && !value.includes("/");
}

export function parseGs1Path(pathname: string): { gtin: string; lot: string; serial: string } | null {
  const parts = pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
  if (parts[0] !== "01" || !parts[1]) return null;
  const gtin = normalizeGtin(parts[1]);
  if (!gtin) return null;
  let lot = "";
  let serial = "";
  for (let i = 2; i < parts.length; i += 2) {
    const ai = parts[i];
    const value = parts[i + 1] ?? "";
    if (!qualifierOk(value)) return null;
    if (ai === "10" && !lot) lot = value;
    else if (ai === "21" && !serial) serial = value;
    else return null;
  }
  return { gtin, lot, serial };
}

export function gs1Path(gtin: string, lot = "", serial = ""): string {
  let path = `/01/${gtin}`;
  if (lot) path += `/10/${encodeURIComponent(lot)}`;
  if (serial) path += `/21/${encodeURIComponent(serial)}`;
  return path;
}

export function linksetDocument(
  anchor: string,
  routes: { linkType: string; url: string; lang: string; region: string }[],
): { linkset: Record<string, unknown>[] } {
  const entry: Record<string, unknown> = { anchor: anchor.split("?")[0] ?? anchor };
  for (const rule of routes) {
    const key = linkTypeVoc(rule.linkType || "gs1:pip");
    const list = (entry[key] as { href: string; hreflang?: string[] }[] | undefined) ?? [];
    const langtag = [rule.lang, rule.region].filter(Boolean).join("-");
    list.push(langtag ? { href: rule.url, hreflang: [langtag] } : { href: rule.url });
    entry[key] = list;
  }
  return { linkset: [entry] };
}
