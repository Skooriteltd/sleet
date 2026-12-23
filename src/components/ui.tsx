import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const tones = {
  primary: "bg-signal text-signal-ink hover:opacity-90",
  ink: "bg-ink text-paper hover:opacity-90",
  ghost: "border border-line bg-surface text-ink hover:bg-paper-2",
  danger: "bg-danger-soft text-danger hover:opacity-90",
  quiet: "text-ink-soft hover:text-ink",
} as const;

export function Button({
  tone = "primary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof tones }) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

const fieldClass = "w-full rounded-md border border-line bg-surface px-3 text-sm text-ink";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(fieldClass, "h-11", props.className)} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(fieldClass, "min-h-28 py-3", props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cn(fieldClass, "h-11", props.className)} />;
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function Pill({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "signal" | "copper" | "danger";
}) {
  const toneset = {
    neutral: "bg-paper-2 text-ink-soft",
    signal: "bg-signal-soft text-signal",
    copper: "bg-copper-soft text-copper",
    danger: "bg-danger-soft text-danger",
  }[tone];
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize", toneset)}>{children}</span>;
}

export function statusTone(status: string): "neutral" | "signal" | "copper" | "danger" {
  if (status === "active" || status === "in_market") return "signal";
  if (status === "paused" || status === "scheduled" || status === "draft") return "copper";
  if (status === "expired" || status === "archived" || status === "retired") return "danger";
  return "neutral";
}
