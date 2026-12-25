import { cn } from "@/lib/utils";

export function Wordmark({ tone = "ink", className }: { tone?: "ink" | "paper"; className?: string }) {
  const src = tone === "paper" ? "/brand/sleet-lockup-paper.png" : "/brand/sleet-lockup.png";
  return <img src={src} alt="Sleet" className={cn("h-9 w-auto max-w-[12rem] sm:h-10 sm:max-w-none", className)} />;
}
