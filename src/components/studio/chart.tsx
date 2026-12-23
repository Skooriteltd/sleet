import { useState } from "react";

export function ScanChart({ data }: { data: { day: string; scans: number; unique: number }[] }) {
  const [active, setActive] = useState<number | null>(null);
  const total = data.reduce((sum, row) => sum + row.scans, 0);
  if (!total) {
    return <p className="flex h-56 items-center text-sm text-muted">No scans in this window.</p>;
  }

  const width = 640;
  const height = 220;
  const pad = { l: 32, r: 8, t: 16, b: 24 };
  const max = Math.max(1, ...data.map((row) => row.scans));
  const innerW = width - pad.l - pad.r;
  const innerH = height - pad.t - pad.b;
  const xAt = (index: number) => pad.l + (data.length === 1 ? innerW / 2 : (index / (data.length - 1)) * innerW);
  const yAt = (value: number) => pad.t + innerH - (value / max) * innerH;
  const line = (key: "scans" | "unique") =>
    data.map((row, index) => `${index === 0 ? "M" : "L"}${xAt(index).toFixed(1)},${yAt(row[key]).toFixed(1)}`).join(" ");
  const area = `${line("scans")} L${xAt(data.length - 1).toFixed(1)},${(pad.t + innerH).toFixed(1)} L${xAt(0).toFixed(1)},${(pad.t + innerH).toFixed(1)} Z`;
  const current = active == null ? null : data[active];

  return (
    <div className="relative h-56">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-full w-full"
        role="img"
        aria-label={`${total} scans in this window`}
        onPointerLeave={() => setActive(null)}
        onPointerMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          if (!rect.width) return;
          const x = ((event.clientX - rect.left) / rect.width) * width;
          let nearest = 0;
          let best = Infinity;
          for (let index = 0; index < data.length; index += 1) {
            const distance = Math.abs(xAt(index) - x);
            if (distance < best) {
              best = distance;
              nearest = index;
            }
          }
          setActive(nearest);
        }}
      >
        <text x={pad.l - 6} y={pad.t + 4} textAnchor="end" fill="var(--color-muted)" fontSize="12">
          {max}
        </text>
        <text x={pad.l - 6} y={pad.t + innerH} textAnchor="end" fill="var(--color-muted)" fontSize="12">
          0
        </text>
        {tickIndexes(data.length).map((index) => (
          <text key={data[index].day} x={xAt(index)} y={height - 4} textAnchor="middle" fill="var(--color-muted)" fontSize="12">
            {data[index].day.slice(5)}
          </text>
        ))}
        <path d={area} fill="var(--color-signal-soft)" />
        <path d={line("scans")} fill="none" stroke="var(--color-signal)" strokeWidth="2" />
        <path d={line("unique")} fill="none" stroke="var(--color-copper)" strokeWidth="1.5" />
        {current ? <line x1={xAt(active ?? 0)} x2={xAt(active ?? 0)} y1={pad.t} y2={pad.t + innerH} stroke="var(--color-line)" /> : null}
      </svg>
      <p className="pointer-events-none absolute top-0 right-0 font-mono text-xs text-muted">
        {current ? `${current.day.slice(5)} · ${current.scans} scans · ${current.unique} first` : ""}
      </p>
    </div>
  );
}

function tickIndexes(count: number): number[] {
  if (count <= 1) return [0];
  const steps = Math.min(5, count);
  const indexes: number[] = [];
  for (let step = 0; step < steps; step += 1) indexes.push(Math.round((step * (count - 1)) / (steps - 1)));
  return [...new Set(indexes)];
}
