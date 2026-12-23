import { countryCode } from "./report.ts";

export const YOUTUBE_HOSTS = ["youtube.com", "m.youtube.com", "youtu.be", "youtube-nocookie.com"] as const;
export const SOCIAL_HOSTS = ["facebook.com", "fb.com", "m.facebook.com", "twitter.com", "x.com", "mobile.twitter.com"] as const;

export function allowedHttps(url: string, hosts: readonly string[]): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) return false;
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  const bare = host.startsWith("www.") ? host.slice(4) : host;
  return hosts.includes(host) || hosts.includes(bare);
}

export function httpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

/** Clock time as typed. No timezone conversion. Both start and end must parse before either is written. */
export function icsClock(value: string): string {
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return "";
  if (!match[4]) return match[1] + match[2] + match[3];
  return `${match[1]}${match[2]}${match[3]}T${match[4]}${match[5]}${match[6] ?? "00"}`;
}

export function calendarDocument(input: {
  title: string;
  location: string;
  details: string;
  start: string;
  end: string;
}): string {
  const start = icsClock(input.start);
  const end = icsClock(input.end);
  const dated = Boolean(start && end);
  const allDay = dated && !start.includes("T") && !end.includes("T");
  const when = !dated
    ? []
    : allDay
      ? [`DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`]
      : [`DTSTART:${start}`, `DTEND:${end}`];
  const fold = (value: string) => value.replace(/[\r\n]+/g, " ").trim();
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Sleet//EN",
    "BEGIN:VEVENT",
    `SUMMARY:${fold(input.title)}`,
    input.location ? `LOCATION:${fold(input.location)}` : "",
    input.details ? `DESCRIPTION:${fold(input.details)}` : "",
    ...when,
    "END:VEVENT",
    "END:VCALENDAR",
  ]
    .filter(Boolean)
    .join("\r\n");
}

export type ScanPlace = { country: string; region: string; city: string };

function cleanToken(value: string, max: number): string {
  return value.replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
}

/** Edge headers only. A language tag is not a place. */
export function scanPlace(headers: { get(name: string): string | null }): ScanPlace {
  const country = countryCode(headers.get("x-vercel-ip-country") || headers.get("cf-ipcountry") || "");
  const region = cleanToken(headers.get("x-vercel-ip-country-region") || "", 40);
  const city = cleanToken(headers.get("x-vercel-ip-city") || headers.get("cf-ipcity") || "", 80);
  return { country, region, city };
}
