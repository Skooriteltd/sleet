import jsQR from "jsqr";

/** Decode pixels that are already on the device. This function does not send them anywhere. */
export function readQr(data: Uint8ClampedArray, width: number, height: number): string | null {
  const hit = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  const text = hit?.data?.trim() ?? "";
  return text || null;
}

/** Longest edge for a decode. A phone sensor is far larger than a QR needs. */
export function frameSize(width: number, height: number, maxEdge = 480): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return { width: 0, height: 0 };
  const edge = Math.max(width, height);
  const scale = edge > maxEdge ? maxEdge / edge : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function isHttpUrlText(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}