import { isHttpUrl } from "./model.ts";
import { canonicalLinkType } from "./gs1.ts";

export type MarketRule = {
  lang: string;
  region: string;
  url: string;
  linkType: string;
};

export function sanitizeRules(raw: unknown): MarketRule[] {
  if (!Array.isArray(raw)) return [];
  const out: MarketRule[] = [];
  for (const item of raw) {
    if (out.length >= 8) break;
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const url = typeof row.url === "string" ? row.url.trim() : "";
    if (!isHttpUrl(url)) continue;
    const lang = typeof row.lang === "string" ? row.lang.trim().toLowerCase().slice(0, 2) : "";
    const region = typeof row.region === "string" ? row.region.trim().toUpperCase().slice(0, 2) : "";
    if (lang && !/^[a-z]{2}$/.test(lang)) continue;
    if (region && !/^[A-Z]{2}$/.test(region)) continue;
    const linkType = canonicalLinkType(typeof row.linkType === "string" ? row.linkType : "");
    out.push({ lang, region, url, linkType });
  }
  return out;
}

export function matchMarket(
  rules: MarketRule[],
  input: { lang: string; region: string; linkType?: string },
): MarketRule | null {
  const type = input.linkType ?? "";
  const pool = rules.filter((rule) => rule.linkType === type);
  const lang = input.lang.toLowerCase().slice(0, 2);
  const region = input.region.toUpperCase();
  return (
    pool.find((rule) => rule.region === region && rule.lang === lang) ||
    pool.find((rule) => rule.region === region && !rule.lang) ||
    pool.find((rule) => !rule.region && rule.lang === lang) ||
    pool.find((rule) => !rule.region && !rule.lang) ||
    null
  );
}

export function pickMarket(
  rules: MarketRule[],
  input: { lang: string; region: string; linkType?: string },
): string | null {
  return matchMarket(rules, input)?.url ?? null;
}

/** Region subtag of the first Accept-Language tag. `en-GB` is GB. Not a stored location. */
export function regionFromAcceptLanguage(header: string | null): string {
  const tag = (header ?? "").split(",")[0]?.split(";")[0]?.trim() ?? "";
  const parts = tag.split("-");
  for (let i = 1; i < parts.length; i += 1) {
    const part = parts[i] ?? "";
    if (/^[A-Za-z]{2}$/.test(part)) return part.toUpperCase();
  }
  return "";
}
