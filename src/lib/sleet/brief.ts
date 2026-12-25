import { countryName, routeLabel } from "./report.ts";

export type ScanFacts = {
  scannedAt: string;
  device: string;
  os: string;
  browser: string;
  isUnique: boolean;
  outcome: string;
  city: string;
  region: string;
  country: string;
  routeKey: string;
};

const OUTCOME: Record<string, string> = {
  redirect: "opened the destination",
  view: "read the page on the symbol",
  denied: "stopped at the password",
  challenge: "was asked for the password",
  invalid: "did not pass the password",
  expired: "found the symbol expired",
  paused: "found the symbol paused",
  scheduled: "arrived before the symbol was live",
  archived: "found the symbol retired",
  review: "was closed as a review",
  signup: "was closed as a signup",
  add_to_cart: "was closed as a cart",
};

/** Monday of the UTC week, as YYYY-MM-DD. */
export function utcWeekStart(now: Date): string {
  const day = now.getUTCDay();
  const delta = day === 0 ? 6 : day - 1;
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - delta));
  return monday.toISOString().slice(0, 10);
}

/** A weekly summary is due when nothing has been sent since this Monday. */
export function digestDue(sentOn: string | null | undefined, now: Date): boolean {
  const sent = (sentOn ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(sent)) return true;
  return sent < utcWeekStart(now);
}

export function scanStory(scan: ScanFacts): { when: string; where: string; how: string; line: string } {
  const when = whenLabel(scan.scannedAt);
  const where = whereLabel(scan);
  const how = howLabel(scan);
  return { when, where, how, line: `${when}. ${where}. ${how}.` };
}

function whenLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short",
  }).format(date);
}

function whereLabel(scan: ScanFacts): string {
  const country = scan.country.trim().toUpperCase();
  const place = [scan.city, scan.region, country ? countryName(country) : ""].map((part) => part.trim()).filter(Boolean);
  return place.length ? place.join(", ") : "The network did not send a place";
}

function howLabel(scan: ScanFacts): string {
  const visit = scan.isUnique ? "First visit" : "Return visit";
  const device = [scan.device, scan.os, scan.browser].map((part) => part.trim()).filter(Boolean).join(", ") || "unknown device";
  const outcome = OUTCOME[scan.outcome] ?? (scan.outcome ? `outcome ${scan.outcome}` : "no outcome recorded");
  const route = routeLabel(scan.routeKey);
  return [visit, device, outcome, route ? `via ${route}` : ""].filter(Boolean).join(", ");
}

/** ISO weekday: 1 Monday … 7 Sunday, in UTC. */
export function isoWeekday(now: Date): number {
  const day = now.getUTCDay();
  return day === 0 ? 7 : day;
}

export function utcDay(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString().slice(0, 10);
}

export function shiftUtcDay(day: string, days: number): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, (date ?? 1) + days)).toISOString().slice(0, 10);
}

export function previousUtcDay(now: Date): string {
  return shiftUtcDay(utcDay(now), -1);
}

/** A weekly letter sends only on the chosen weekday. Changing Tuesday to Friday does not send on Wednesday. */
export function weeklySendToday(weekday: number, now: Date): boolean {
  const wanted = weekday >= 1 && weekday <= 7 ? weekday : 1;
  return isoWeekday(now) === wanted;
}

export function digestLetter(input: {
  workspace: string;
  windowLabel: string;
  scans: number;
  unique: number;
  rate: string;
  yieldText: string | null;
  trend: string;
  place: string;
  unplaced: number;
  reviews: number;
  signups: number;
  carts: number;
  devices: string;
  link: string;
}): { subject: string; text: string } {
  const name = input.workspace.trim() || "Studio";
  const performance = input.scans <= 0
    ? "Performance: No scans."
    : `Performance: ${input.scans} scans. ${input.unique} unique visitors. ${input.rate}.${input.yieldText ? ` Yield ${input.yieldText}.` : ""}`;
  const location = input.scans <= 0
    ? "Location: No scans."
    : `Location: ${input.place || "The network did not send a place."} ${input.unplaced} had no place.`;
  const lines = [
    name,
    input.windowLabel,
    "",
    performance,
    `Trend: ${input.trend}`,
    location,
    `Engagement: ${input.reviews} reviews, ${input.signups} signups, ${input.carts} carts. ${input.devices || "No device was recorded."}`,
    "",
    "Not a list of visits. A unique visitor is one device and network, not a named person.",
  ];
  if (input.link) lines.push(input.link);
  return { subject: `${name}: ${input.scans} scans, ${input.windowLabel}`, text: lines.join("\n") };
}

