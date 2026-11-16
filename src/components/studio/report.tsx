import { useState } from "react";
import { Button, Input } from "@/components/ui";
import { downloadScans } from "@/lib/sleet/fns";
import type { CountryStat, RuleStat } from "@/lib/sleet/report";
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
            "h-9 rounded-md px-3 text-sm",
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
          "h-9 rounded-md px-3 text-sm",
          span.preset === "custom" ? "bg-ink text-paper" : "border border-line bg-surface",
        )}
        onClick={() => onChange(reportWindow({ preset: "custom", from: span.from, to: span.to }))}
      >
        Custom
      </button>
      {span.preset === "custom" ? (
        <>
          <Input className="h-9 w-40" type="date" value={span.from} onChange={(event) => onChange(reportWindow({ preset: "custom", from: event.target.value, to: span.to }))} />
          <Input className="h-9 w-40" type="date" value={span.to} onChange={(event) => onChange(reportWindow({ preset: "custom", from: span.from, to: event.target.value }))} />
        </>
      ) : null}
    </div>
  );
}

export function ExportScans({ span, codeId }: { span: ReportWindow; codeId?: string }) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  return (
    <div className="flex items-center gap-2">
      <Button
        tone="ghost"
        className="h-9"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setNote("");
          void downloadScans({ data: { codeId, preset: span.preset, from: span.from, to: span.to } })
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
            <span>{row.name}</span>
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

export function periodLine(series: { scans: number; unique: number }[]) {
  return series.reduce((sum, row) => ({ scans: sum.scans + row.scans, unique: sum.unique + row.unique }), { scans: 0, unique: 0 });
}

export { windowLabel };
