import { useEffect, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function ScanChart({ data }: { data: { day: string; scans: number; unique: number }[] }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const total = data.reduce((sum, row) => sum + row.scans, 0);
  if (!total) {
    return <p className="flex h-56 items-center text-sm text-muted">No scans in the last 14 days.</p>;
  }
  if (!ready) return <div className="h-56" />;
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="day" tickFormatter={(day: string) => day.slice(5)} tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} width={32} tick={{ fill: "var(--color-muted)", fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{
              background: "var(--color-surface)",
              border: "1px solid var(--color-line)",
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Area type="monotone" dataKey="scans" name="Scans" stroke="var(--color-signal)" fill="var(--color-signal-soft)" strokeWidth={2} />
          <Area type="monotone" dataKey="unique" name="Unique" stroke="var(--color-copper)" fill="transparent" strokeWidth={1.5} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
