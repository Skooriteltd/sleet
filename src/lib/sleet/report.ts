import { csvCell } from "./csv.ts";
import { GS1_LINK_TYPES } from "./gs1.ts";
import type { MarketRule } from "./market.ts";

const ROUTE_KEY = /^(ios|android|desktop|default|m\|[A-Za-z0-9:]{0,48}\|[a-z]{0,2}\|[A-Z]{0,2})$/;

export type RuleStat = {
  key: string;
  label: string;
  scans: number;
  unique: number;
  share: number;
};

export type CountryStat = {
  code: string;
  name: string;
  scans: number;
  unique: number;
};

export type PlaceStat = {
  city: string;
  region: string;
  country: string;
  name: string;
  scans: number;
};

export type CsvScan = {
  story: string;
  time: string;
  symbol: string;
  device: string;
  os: string;
  browser: string;
  language: string;
  outcome: string;
  closed: string;
  unique: string;
  city: string;
  region: string;
  country: string;
};

export function countryCode(value: string | undefined): string {
  const code = (value ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) && code !== "XX" ? code : "";
}

export function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

export function cleanRouteKey(value: string | undefined): string {
  const key = (value ?? "").slice(0, 80);
  return ROUTE_KEY.test(key) ? key : "";
}

export function marketKey(rule: Pick<MarketRule, "linkType" | "lang" | "region">): string {
  return `m|${rule.linkType}|${rule.lang}|${rule.region}`;
}

export function routeLabel(key: string): string {
  if (key === "ios") return "iPhone";
  if (key === "android") return "Android";
  if (key === "desktop") return "Desktop";
  if (key === "default") return "Default";
  if (!key.startsWith("m|")) return key ? "Retired rule" : "";
  const [, linkType, lang, region] = key.split("|");
  const typed = GS1_LINK_TYPES.find((item) => item.id === linkType)?.label;
  const where = [lang, region].filter(Boolean).join("-");
  if (typed) return where ? `${typed} · ${where}` : typed;
  return where ? `Market · ${where}` : "Market default";
}

export function mergeRules(configured: string[], counts: { key: string; scans: number; unique: number }[]): RuleStat[] {
  const map = new Map(counts.map((row) => [row.key, row]));
  const seen = new Set<string>();
  const rows: { key: string; scans: number; unique: number }[] = [];
  for (const key of configured) {
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const hit = map.get(key);
    rows.push({ key, scans: hit?.scans ?? 0, unique: hit?.unique ?? 0 });
  }
  for (const hit of counts) {
    if (!hit.key || seen.has(hit.key)) continue;
    seen.add(hit.key);
    rows.push(hit);
  }
  const blank = map.get("");
  if (blank && blank.scans > 0) rows.push({ key: "", scans: blank.scans, unique: blank.unique });
  const total = rows.reduce((sum, row) => sum + row.scans, 0);
  return rows.map((row) => ({
    key: row.key,
    label: row.key ? routeLabel(row.key) : "Not recorded",
    scans: row.scans,
    unique: row.unique,
    share: total > 0 ? row.scans / total : 0,
  }));
}

const CSV_HEADER = "story,time,symbol,device,os,browser,language,outcome,closed,unique,city,region,country";

export function scanCsv(rows: CsvScan[]): string {
  const lines = [CSV_HEADER];
  for (const row of rows) {
    lines.push(
      [row.story, row.time, row.symbol, row.device, row.os, row.browser, row.language, row.outcome, row.closed, row.unique, row.city, row.region, row.country]
        .map((value) => csvCell(value))
        .join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

/** Twenty-four UTC hours. Missing hours stay zero so morning and evening cannot merge. */
export function fillHours(rows: { hour: number; scans: number }[]): { hour: number; scans: number }[] {
  const map = new Map(rows.map((row) => [row.hour, row.scans]));
  return Array.from({ length: 24 }, (_, hour) => ({ hour, scans: map.get(hour) ?? 0 }));
}
