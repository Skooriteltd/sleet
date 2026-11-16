export type WindowPreset = "7" | "30" | "90" | "custom";

export type ReportWindow = {
  preset: WindowPreset;
  from: string;
  to: string;
  days: number;
};

const MAX_DAYS = 366;
const DAY = 86400000;

export function daysWindow(days: number, now = new Date()): ReportWindow {
  const span = Math.min(MAX_DAYS, Math.max(1, Math.floor(days)));
  const to = utcToday(now);
  const from = addDays(to, -(span - 1));
  const preset: WindowPreset = span === 7 || span === 30 || span === 90 ? (String(span) as WindowPreset) : "custom";
  return { preset, from: isoDate(from), to: isoDate(to), days: span };
}

export function reportWindow(
  input: { preset?: string; from?: string; to?: string } | undefined,
  now = new Date(),
): ReportWindow {
  const preset = input?.preset === "7" || input?.preset === "90" || input?.preset === "custom" ? input.preset : "30";
  if (preset !== "custom") return daysWindow(Number(preset), now);
  const from = parseUtc(input?.from);
  const to = parseUtc(input?.to);
  if (!from || !to) return daysWindow(30, now);
  let start = from;
  let end = to;
  if (start.getTime() > end.getTime()) [start, end] = [end, start];
  const days = Math.round((end.getTime() - start.getTime()) / DAY) + 1;
  if (days > MAX_DAYS) start = addDays(end, -(MAX_DAYS - 1));
  const span = Math.round((end.getTime() - start.getTime()) / DAY) + 1;
  return { preset: "custom", from: isoDate(start), to: isoDate(end), days: span };
}

/** API default stays a fortnight when the caller does not ask. */
export function analyticsWindow(params: { preset?: string | null; from?: string | null; to?: string | null }): ReportWindow {
  const preset = params.preset ?? "";
  const from = params.from ?? "";
  const to = params.to ?? "";
  if (!preset && !from && !to) return daysWindow(14);
  return reportWindow({ preset, from, to });
}

export function previousWindow(span: ReportWindow): ReportWindow {
  const start = parseUtc(span.from);
  if (!start) return span;
  const end = addDays(start, -1);
  const from = addDays(end, -(span.days - 1));
  return { preset: "custom", from: isoDate(from), to: isoDate(end), days: span.days };
}

export function windowBounds(span: ReportWindow): { start: string; end: string } {
  const to = parseUtc(span.to);
  const end = to ? addDays(to, 1) : utcToday(new Date());
  return { start: `${span.from}T00:00:00.000Z`, end: `${isoDate(end)}T00:00:00.000Z` };
}

export function eachDay(from: string, to: string): string[] {
  const start = parseUtc(from);
  const end = parseUtc(to);
  if (!start || !end) return [];
  const out: string[] = [];
  for (let cursor = start, i = 0; i < MAX_DAYS && cursor.getTime() <= end.getTime(); i += 1) {
    out.push(isoDate(cursor));
    cursor = addDays(cursor, 1);
  }
  return out;
}

export function windowLabel(span: ReportWindow): string {
  if (span.preset === "7") return "Last 7 days";
  if (span.preset === "30") return "Last 30 days";
  if (span.preset === "90") return "Last 90 days";
  return `${span.from} – ${span.to}`;
}

function utcToday(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function parseUtc(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}

function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}
