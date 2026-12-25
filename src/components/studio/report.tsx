import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { downloadScans } from "@/lib/sleet/fns";
import type { CountryStat, PlaceStat, RuleStat } from "@/lib/sleet/report";
import { scanStory, type ScanFacts } from "@/lib/sleet/brief";
import { routeAddress } from "@/lib/sleet/rules";
import type { CodeRow } from "@/lib/sleet/model";
import { reportWindow, windowLabel, type ReportWindow } from "@/lib/sleet/window";
import { cn } from "@/lib/utils";

const PRESETS = [
  { id: "7", label: "7 days" },
  { id: "30", label: "30 days" },
  { id: "90", label: "90 days" },
] as const;

export function WindowBar({ span, onChange }: { span: ReportWindow; onChange: (next: ReportWindow) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {PRESETS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={cn(
            "h-11 rounded-md px-3 text-sm",
            span.preset === item.id ? "bg-ink text-paper" : "border border-line bg-surface",
          )}
          onClick={() => onChange(reportWindow({ preset: item.id }))}
        >
          {item.label}
        </button>
      ))}
      <button
        type="button"
        className={cn(
          "h-11 rounded-md px-3 text-sm",
          span.preset === "custom" ? "bg-ink text-paper" : "border border-line bg-surface",
        )}
        onClick={() => onChange(reportWindow({ preset: "custom", from: span.from, to: span.to }))}
      >
        Custom
      </button>
      {span.preset === "custom" ? (
        <>
          <Input className="h-11 w-full max-w-40" type="date" value={span.from} onChange={(event) => onChange(reportWindow({ preset: "custom", from: event.target.value, to: span.to }))} />
          <Input className="h-11 w-full max-w-40" type="date" value={span.to} onChange={(event) => onChange(reportWindow({ preset: "custom", from: span.from, to: event.target.value }))} />
        </>
      ) : null}
    </div>
  );
}

export function ExportScans({ span, codeId, campaignId }: { span: ReportWindow; codeId?: string; campaignId?: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="flex items-center gap-2">
      <Button
        tone="ghost"
        className="h-11"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setNote("");
          void downloadScans({ data: { codeId, campaignId, preset: span.preset, from: span.from, to: span.to } })
            .then((result) => {
              if (result.error || !result.csv || !result.filename) {
                setNote(result.error || "Export failed.");
                return;
              }
              const blob = new Blob([result.csv], { type: "text/csv;charset=utf-8" });
              const url = URL.createObjectURL(blob);
              const link = document.createElement("a");
              link.href = url;
              link.download = result.filename;
              link.click();
              URL.revokeObjectURL(url);
              setNote(result.truncated ? "First 10,000 rows." : "");
            })
            .catch(() => setNote("Export failed."))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? "Exporting…" : "Export CSV"}
      </Button>
      {note ? <span className="text-xs text-muted">{note}</span> : null}
    </div>
  );
}

export function RuleSplit({
  rows,
  code,
}: {
  rows: RuleStat[];
  code?: Pick<CodeRow, "kind" | "iosUrl" | "androidUrl" | "desktopUrl" | "payload" | "routes">;
}) {
  return (
    <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead className="text-muted">
        <tr>
          <th className="px-4 py-3 font-medium">Rule</th>
          <th className="px-3 py-3 text-right font-medium">Scans</th>
          <th className="px-3 py-3 text-right font-medium">Unique</th>
          <th className="px-4 py-3 text-right font-medium">Share</th>
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr><td className="px-4 py-4 text-muted" colSpan={4}>No redirect landed in this view.</td></tr>
        ) : null}
        {rows.map((row) => {
          const address = code ? routeAddress(code, row.key) : "";
          return (
            <tr key={row.key || "blank"} className="border-t border-line">
              <td className="px-4 py-3">
                <div className="font-medium">{row.label}</div>
                {address ? <div className="mt-0.5 max-w-md truncate font-mono text-xs text-muted">{address}</div> : null}
                <div className="mt-2 h-1.5 rounded-full bg-paper-2">
                  <div className="h-1.5 rounded-full bg-signal" style={{ width: `${Math.round(row.share * 100)}%` }} />
                </div>
              </td>
              <td className="px-3 py-3 text-right tabular-nums">{row.scans}</td>
              <td className="px-3 py-3 text-right tabular-nums text-muted">{row.unique}</td>
              <td className="px-4 py-3 text-right tabular-nums">{row.scans ? `${Math.round(row.share * 1000) / 10}%` : "—"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}

export function PlaceList({ rows, unplaced }: { rows: PlaceStat[]; unplaced: number }) {
  return (
    <div>
      <ul className="space-y-3">
        {rows.length === 0 ? <li className="text-sm text-muted">No place on these scans.</li> : null}
        {rows.map((row) => (
          <li key={`${row.city}|${row.region}|${row.country}`} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">{row.name}</span>
            <span className="font-mono tabular-nums text-muted">{row.scans}</span>
          </li>
        ))}
      </ul>
      {unplaced > 0 ? <p className="mt-3 text-xs text-muted">{unplaced} scans have no place.</p> : null}
    </div>
  );
}

export function CountryList({ rows, total }: { rows: CountryStat[]; total: number }) {
  const known = rows.reduce((sum, row) => sum + row.scans, 0);
  return (
    <div>
      <ul className="space-y-3">
        {rows.length === 0 ? <li className="text-sm text-muted">No country on these scans.</li> : null}
        {rows.map((row) => (
          <li key={row.code} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 break-words">{row.name}</span>
            <span className="font-mono tabular-nums text-muted">
              {row.scans}
              {total > 0 ? ` · ${Math.round((row.scans / total) * 1000) / 10}%` : ""}
            </span>
          </li>
        ))}
      </ul>
      {total > known ? <p className="mt-3 text-xs text-muted">{total - known} scans have no country.</p> : null}
    </div>
  );
}

export function HourStrip({ rows }: { rows: { hour: number; scans: number }[] }) {
  const max = Math.max(1, ...rows.map((row) => row.scans));
  const total = rows.reduce((sum, row) => sum + row.scans, 0);
  if (!total) return null;
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs text-muted">Hour of day, UTC. Not the phone’s clock.</p>
      <div className="flex h-16 items-end gap-px" role="img" aria-label={`${total} scans by hour, UTC`}>
        {rows.map((row) => (
          <div
            key={row.hour}
            title={`${String(row.hour).padStart(2, "0")}:00 UTC · ${row.scans}`}
            className="min-w-0 flex-1 rounded-sm bg-signal"
            style={{ height: `${Math.max(row.scans ? 8 : 0, Math.round((row.scans / max) * 100))}%` }}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-muted">
        <span>00</span>
        <span>12</span>
        <span>23</span>
      </div>
    </div>
  );
}

export function MediumTable({ rows }: { rows: { medium: string; label: string; scans: number; unique: number; yield: number | null }[] }) {
  if (!rows.length) return <p className="px-4 py-4 text-sm text-muted">No placement with a medium in this window.</p>;
  return (
    <div className="overflow-x-auto">
    <table className="w-full text-left text-sm">
      <thead className="text-muted">
        <tr>
          <th className="px-4 py-3 font-medium">Medium</th>
          <th className="px-3 py-3 font-medium">Scans</th>
          <th className="px-3 py-3 font-medium">Unique</th>
          <th className="px-4 py-3 font-medium">Yield</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.medium} className="border-t border-line">
            <td className="px-4 py-3">{row.label}</td>
            <td className="px-3 py-3 tabular-nums">{row.scans}</td>
            <td className="px-3 py-3 tabular-nums">{row.unique}</td>
            <td className="px-4 py-3 tabular-nums">{row.yield == null ? "—" : `${Math.round(row.yield * 1000) / 10}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

export function ScanLine({ scan, title }: { scan: ScanFacts; title?: string }) {
  const story = scanStory(scan);
  return (
    <li className="border-t border-line px-4 py-3">
      {title ? <p className="font-medium">{title}</p> : null}
      <p className="text-sm text-ink-soft">{story.line}</p>
    </li>
  );
}

export { windowLabel };
