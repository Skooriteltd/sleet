import { digestLetter, isoWeekday, previousUtcDay, shiftUtcDay, utcDay } from "./brief";
import { claimDaily, claimWeekly, dueDaily, dueWeekly, overview, releaseDaily, releaseWeekly } from "./data.server";
import { sendTextMail } from "./mail";
import { engagedCount, engagementRate, trendLine, yieldText } from "./reading";
import { mailReady } from "./runtime";
import { reportWindow } from "./window";

function studioLink(): string {
  const raw = (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "");
  if (!raw || raw === "localhost" || raw.startsWith("127.")) return "";
  return `https://${raw}/app`;
}

function letterFor(
  workspace: string,
  windowLabel: string,
  stats: Awaited<ReturnType<typeof overview>>,
  prior: string,
) {
  const count = (kind: string) => stats.closed.find((row) => row.kind === kind)?.count ?? 0;
  return digestLetter({
    workspace,
    windowLabel,
    scans: stats.scans,
    unique: stats.unique,
    rate: engagementRate(stats.scans, engagedCount(stats.closed)),
    yieldText: yieldText(stats.unique, stats.distributed),
    trend: trendLine(stats.scans, stats.scansPrev, prior),
    place: stats.places[0]?.name ?? "",
    unplaced: stats.unplaced,
    reviews: count("review"),
    signups: count("signup"),
    carts: count("add_to_cart"),
    devices: stats.devices.map((row) => `${row.device || "unknown"} ${row.count}`).join(", "),
    link: studioLink(),
  });
}

/** Daily covers yesterday. Weekly sends only on the owner's weekday, for the seven days ending today. */
export async function sendDueDigests(now = new Date()): Promise<number> {
  if (!mailReady(process.env)) return 0;
  let sent = 0;
  const yesterday = previousUtcDay(now);
  for (const row of await dueDaily(yesterday, 20)) {
    if (!(await claimDaily(row.userId, yesterday))) continue;
    try {
      const stats = await overview(row.userId, reportWindow({ preset: "custom", from: yesterday, to: yesterday }));
      if (stats.totalCodes === 0) continue;
      await sendTextMail(row.email, letterFor(row.workspace, yesterday, stats, "previous day"));
      sent += 1;
    } catch (error) {
      console.error("[sleet] digest", error);
      await releaseDaily(row.userId, yesterday);
    }
  }
  const today = utcDay(now);
  const weekday = isoWeekday(now);
  const from = shiftUtcDay(today, -6);
  for (const row of await dueWeekly(today, weekday, 20)) {
    if (!(await claimWeekly(row.userId, today, weekday))) continue;
    try {
      const stats = await overview(row.userId, reportWindow({ preset: "custom", from, to: today }));
      if (stats.totalCodes === 0) continue;
      await sendTextMail(row.email, letterFor(row.workspace, `${from} to ${today}`, stats, "previous seven days"));
      sent += 1;
    } catch (error) {
      console.error("[sleet] digest", error);
      await releaseWeekly(row.userId, today);
    }
  }
  return sent;
}
