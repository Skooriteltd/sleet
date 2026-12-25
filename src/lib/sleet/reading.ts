const ENGAGED = new Set(["review", "signup", "add_to_cart"]);

export function engagedCount(rows: { kind: string; count: number }[]): number {
  return rows.reduce((sum, row) => sum + (ENGAGED.has(row.kind) ? row.count : 0), 0);
}

/** Closed visits divided by scans. Zero scans is not 0%. */
export function engagementRate(scans: number, closed: number): string {
  if (scans <= 0) return "No scans";
  if (closed <= 0) return "None closed";
  const pct = Math.round((closed / scans) * 1000) / 10;
  return `${pct}%`;
}

/** Window uniques divided by pieces put out. Null when nothing was distributed. */
export function yieldText(unique: number, distributed: number): string | null {
  if (distributed <= 0) return null;
  const pct = Math.round((unique / distributed) * 1000) / 10;
  return `${pct}%`;
}

export function trendLine(current: number, previous: number, prior: string): string {
  if (previous <= 0) return current > 0 ? `The ${prior} had none.` : `The ${prior} was also quiet.`;
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% versus the ${prior}.`;
}
