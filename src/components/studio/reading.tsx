import { ScanChart } from "@/components/studio/chart";
import { HourStrip, PlaceList } from "@/components/studio/report";
import type { DayPoint } from "@/lib/sleet/data.server";
import { engagedCount, engagementRate, yieldText } from "@/lib/sleet/reading";
import type { PlaceStat } from "@/lib/sleet/report";

const CLOSED = [
  { kind: "review", label: "Reviews" },
  { kind: "signup", label: "Signups" },
  { kind: "add_to_cart", label: "Carts" },
] as const;

export function ReadingBoard({
  scans,
  unique,
  closed,
  distributed,
  series,
  hours,
  places,
  unplaced,
  devices,
}: {
  scans: number;
  unique: number;
  closed: { kind: string; count: number }[];
  distributed: number;
  series: DayPoint[];
  hours: { hour: number; scans: number }[];
  places: PlaceStat[];
  unplaced: number;
  devices: { device: string; count: number }[];
}) {
  const rate = engagementRate(scans, engagedCount(closed));
  const printed = yieldText(unique, distributed);
  const deviceMax = Math.max(1, ...devices.map((row) => row.count));
  return (
    <div className="space-y-6">
      <section>
        <h2 className="font-display text-2xl">Performance</h2>
        <dl className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile label="Scans" value={String(scans)} hint="In this window" />
          <Tile label="Unique visitors" value={String(unique)} hint="One device and network. Not a named person." />
          <Tile label="Engagement" value={rate} hint="Reviews, signups, and carts divided by scans." />
          {printed ? <Tile label="Yield" value={printed} hint={`${distributed} pieces distributed`} /> : null}
        </dl>
      </section>
      <section className="border border-line bg-surface p-4 md:p-6">
        <h2 className="font-medium">Trend</h2>
        <p className="text-xs text-muted">Each day in this window. Hours are UTC, 0 through 23.</p>
        <ScanChart data={series} />
        <HourStrip rows={hours} />
      </section>
      <section className="border border-line bg-surface p-4 md:p-6">
        <h2 className="font-medium">Location</h2>
        <p className="mt-1 mb-3 text-xs text-muted">
          {scans === 0 ? "No scans." : `${unplaced} had no place. A city is kept only when the network sends one.`}
        </p>
        <PlaceList rows={places} unplaced={unplaced} />
      </section>
      <section className="border border-line bg-surface p-4 md:p-6">
        <h2 className="font-medium">Engagement</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {CLOSED.map((item) => (
            <li key={item.kind} className="rounded-full bg-paper-2 px-3 py-1 text-sm tabular-nums">
              {item.label} {closed.find((row) => row.kind === item.kind)?.count ?? 0}
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-3">
          {devices.length === 0 ? <li className="text-sm text-muted">{scans === 0 ? "No scans." : "No device was recorded."}</li> : null}
          {devices.map((row) => (
            <li key={row.device}>
              <div className="mb-1 flex items-baseline justify-between text-sm">
                <span className="capitalize">{row.device || "Unknown"}</span>
                <span className="font-mono tabular-nums text-muted">{row.count}</span>
              </div>
              <div className="h-2 rounded-full bg-paper-2">
                <div className="h-2 rounded-full bg-signal" style={{ width: `${Math.round((row.count / deviceMax) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="border border-line bg-surface p-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-2 font-display text-4xl tabular-nums">{value}</dd>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}
