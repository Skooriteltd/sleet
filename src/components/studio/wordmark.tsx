import { cn } from "@/lib/utils";

const cells = [1, 1, 1, 1, 0, 1, 1, 1, 0];

export function Wordmark({ tone = "ink", className }: { tone?: "ink" | "paper"; className?: string }) {
  const mark = tone === "ink" ? "bg-ink" : "bg-paper";
  const text = tone === "ink" ? "text-ink" : "text-paper";
  return (
    <span className={cn("inline-flex items-center gap-2 font-display text-2xl tracking-tight", text, className)}>
      <span className="grid h-6 w-6 grid-cols-3 gap-px" aria-hidden>
        {cells.map((on, i) => (
          <span key={i} className={on ? mark : "bg-transparent"} />
        ))}
      </span>
      Sleet
    </span>
  );
}
