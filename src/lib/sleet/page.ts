export function encodeCursor(time: string, id: string): string {
  const raw = btoa(`${time}\n${id}`).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
  return raw;
}

export function decodeCursor(value: string | null | undefined): { time: string; id: string } | null {
  if (!value) return null;
  try {
    const pad = value.replaceAll("-", "+").replaceAll("_", "/");
    const text = atob(pad + "=".repeat((4 - (pad.length % 4)) % 4));
    const split = text.indexOf("\n");
    if (split < 1) return null;
    const time = text.slice(0, split);
    const id = text.slice(split + 1);
    if (!id || id.length > 80 || Number.isNaN(new Date(time).getTime())) return null;
    return { time, id };
  } catch {
    return null;
  }
}

export function clampLimit(value: unknown, fallback = 40): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(100, Math.max(1, Math.floor(n)));
}

export function likeQuery(value: string): string {
  const clean = value.trim().slice(0, 80).replace(/[\\%_]/g, "");
  return clean ? `%${clean}%` : "";
}
