import jsQR from "jsqr";
import {
  adaptiveThreshold,
  contrastStretch,
  cropPixels,
  grayToPixels,
  otsu,
  resizePixels,
  scaleToEdge,
  toGray,
  unsharp,
  type Pixels,
} from "./qr-enhance.ts";

export type { Pixels } from "./qr-enhance.ts";

export type QrHit = {
  text: string;
  /** Which recovery step found the code, for a small status line. */
  pass: string;
};

/** Decode pixels that are already on the device. This function does not send them anywhere. */
export function readQr(data: Uint8ClampedArray, width: number, height: number): string | null {
  if (!width || !height || data.length < width * height * 4) return null;
  // attemptBoth also reads light-on-dark codes, such as Sleet's Night palette.
  const hit = jsQR(data, width, height, { inversionAttempts: "attemptBoth" });
  const text = hit?.data?.trim() ?? "";
  return text || null;
}

function readPixels(image: Pixels): string | null {
  return readQr(image.data, image.width, image.height);
}

/** Longest edge for a decode. A phone sensor is far larger than a QR needs. */
export function frameSize(
  width: number,
  height: number,
  maxEdge = 480,
): { width: number; height: number } {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1)
    return { width: 0, height: 0 };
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

type DetectorLike = { detect(source: unknown): Promise<Array<{ rawValue?: string }>> };
type DetectorCtor = new (options?: { formats?: string[] }) => DetectorLike;

let detector: DetectorLike | null | undefined;

/** Native, often hardware-accelerated detector. Null when the browser lacks it (Safari, Firefox). */
export function nativeDetector(): DetectorLike | null {
  if (detector !== undefined) return detector;
  const ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  if (typeof ctor !== "function") {
    detector = null;
    return null;
  }
  try {
    detector = new ctor({ formats: ["qr_code"] });
  } catch {
    detector = null;
  }
  return detector;
}

/** Try the native detector on a canvas, bitmap, or video frame. Never throws. */
export async function detectNative(source: unknown): Promise<string | null> {
  const d = nativeDetector();
  if (!d || !source) return null;
  try {
    const codes = await d.detect(source);
    for (const code of codes) {
      const text = code.rawValue?.trim();
      if (text) return text;
    }
  } catch {
    return null;
  }
  return null;
}

function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function" && typeof document !== "undefined") {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

function iterateUnsharp(
  gray: Float32Array,
  width: number,
  height: number,
  amount: number,
  radius: number,
  times: number,
) {
  let out = gray;
  for (let i = 0; i < times; i += 1) out = unsharp(out, width, height, amount, radius);
  return out;
}

type Variant = { pass: string; image: Pixels };

/** Recovery variants of one image, cheapest and most common first. */
function* recoveryVariants(image: Pixels, deep = true): Generator<Variant> {
  const { width, height } = image;
  const stretched = contrastStretch(toGray(image));
  yield { pass: "contrast", image: grayToPixels(stretched, width, height) };
  const sharp15 = unsharp(stretched, width, height, 1.5, 2);
  yield { pass: "sharpen", image: grayToPixels(sharp15, width, height) };
  const sharp25 = unsharp(stretched, width, height, 2.5, 2);
  yield { pass: "sharpen-strong", image: grayToPixels(sharp25, width, height) };
  yield { pass: "otsu", image: otsu(stretched, width, height) };
  yield { pass: "adaptive", image: adaptiveThreshold(stretched, width, height) };
  yield { pass: "sharpen-otsu", image: otsu(sharp25, width, height) };
  yield { pass: "sharpen-adaptive", image: adaptiveThreshold(sharp25, width, height) };
  if (!deep) return;
  // Heavier blur: stronger and repeated unsharp masks, then threshold.
  const sharpHeavy = unsharp(stretched, width, height, 4, 3);
  yield { pass: "sharpen-heavy", image: grayToPixels(sharpHeavy, width, height) };
  yield { pass: "sharpen-heavy-otsu", image: otsu(sharpHeavy, width, height) };
  yield { pass: "sharpen-heavy-adaptive", image: adaptiveThreshold(sharpHeavy, width, height) };
  const sharpMax = unsharp(stretched, width, height, 8, 2);
  yield { pass: "sharpen-max-otsu", image: otsu(sharpMax, width, height) };
  const repeated = iterateUnsharp(stretched, width, height, 2, 2, 3);
  yield { pass: "sharpen-repeat", image: grayToPixels(repeated, width, height) };
  yield { pass: "sharpen-repeat-otsu", image: otsu(repeated, width, height) };
  const repeatedWide = iterateUnsharp(stretched, width, height, 2, 3, 3);
  yield { pass: "sharpen-repeat-wide-otsu", image: otsu(repeatedWide, width, height) };
  yield { pass: "adaptive-wide", image: adaptiveThreshold(stretched, width, height, 4, 0.9) };
  yield { pass: "adaptive-narrow", image: adaptiveThreshold(sharp25, width, height, 16, 0.85) };
}

function scalesFor(image: Pixels): Pixels[] {
  const edge = Math.max(image.width, image.height);
  const out: Pixels[] = [];
  const seen = new Set<number>();
  for (const target of [1400, 900, 560, 360]) {
    const e = Math.min(edge, target);
    if (seen.has(e)) continue;
    seen.add(e);
    out.push(e === edge ? image : scaleToEdge(image, e));
  }
  // Tiny pictures: enlarge so each module spans several pixels.
  if (edge < 320) out.push(resizePixels(image, image.width * 2, image.height * 2));
  return out;
}

type Rect = { x: number; y: number; w: number; h: number };

/** Overlapping regions of a large picture: quadrants, centre, and halves. */
export function cropRegions(width: number, height: number): Rect[] {
  if (Math.max(width, height) < 700) return [];
  const cw = width * 0.55;
  const ch = height * 0.55;
  const rects: Rect[] = [
    { x: 0, y: 0, w: cw, h: ch },
    { x: width - cw, y: 0, w: cw, h: ch },
    { x: 0, y: height - ch, w: cw, h: ch },
    { x: width - cw, y: height - ch, w: cw, h: ch },
    { x: (width - cw) / 2, y: (height - ch) / 2, w: cw, h: ch },
  ];
  if (width >= height) {
    rects.push(
      { x: 0, y: 0, w: width * 0.6, h: height },
      { x: width * 0.4, y: 0, w: width * 0.6, h: height },
    );
  } else {
    rects.push(
      { x: 0, y: 0, w: width, h: height * 0.6 },
      { x: 0, y: height * 0.4, w: width, h: height * 0.6 },
    );
  }
  return rects;
}

export type EnhancedOptions = {
  /** Canvas, bitmap, or image the native detector can read. Optional. */
  source?: unknown;
  /** Skip the native detector (tests, or when it already ran). */
  native?: boolean;
  /** Stop starting new recovery work after this many milliseconds. Default 8000. */
  budgetMs?: number;
};

/**
 * Progressive multi-pass decode for uploaded, pasted, or dropped pictures.
 * Stops at the first successful pass and yields between passes so the page can paint.
 */
export async function readQrEnhanced(
  image: Pixels,
  options: EnhancedOptions = {},
): Promise<QrHit | null> {
  if (!image.width || !image.height || image.data.length < image.width * image.height * 4)
    return null;
  const deadline = Date.now() + (options.budgetMs ?? 8000);
  const expired = () => Date.now() > deadline;

  // Pass 1: fast path.
  if (options.native !== false && options.source) {
    const native = await detectNative(options.source);
    if (native) return { text: native, pass: "native" };
  }
  const direct = readPixels(
    Math.max(image.width, image.height) > 2400 ? scaleToEdge(image, 2400) : image,
  );
  if (direct) return { text: direct, pass: "direct" };

  // Pass 2: multiple scales. Shrinking averages away high-frequency noise and mild blur.
  for (const scaled of scalesFor(image)) {
    if (scaled === image) continue;
    const text = readPixels(scaled);
    if (text) return { text, pass: "scaled" };
  }

  // Pass 3: blur, low-contrast, and uneven-light recovery at two scales.
  const recoveryScales: Pixels[] = [];
  for (const target of [800, 480]) {
    const edge = Math.max(image.width, image.height);
    const candidate = edge > target ? scaleToEdge(image, target) : image;
    if (!recoveryScales.includes(candidate)) recoveryScales.push(candidate);
  }
  for (const scaled of recoveryScales) {
    if (expired()) return null;
    for (const variant of recoveryVariants(scaled)) {
      const text = readPixels(variant.image);
      if (text) return { text, pass: variant.pass };
    }
    await yieldToBrowser();
  }

  // Pass 4: crops, for screenshots where the code is a small part of the picture.
  const base = scaleToEdge(image, 2000);
  for (const rect of cropRegions(base.width, base.height)) {
    if (expired()) return null;
    const crop = scaleToEdge(cropPixels(base, rect.x, rect.y, rect.w, rect.h), 800);
    const text = readPixels(crop);
    if (text) return { text, pass: "crop" };
    // Crops only get the lighter recovery set, which keeps a miss on a large screenshot quick.
    for (const variant of recoveryVariants(crop, false)) {
      const found = readPixels(variant.image);
      if (found) return { text: found, pass: `crop-${variant.pass}` };
    }
    await yieldToBrowser();
  }
  return null;
}

/** Alias for callers that think in terms of pictures rather than frames. */
export const decodeQrImage = readQrEnhanced;

/**
 * Lightweight recovery for a live camera frame (already about 480px).
 * Meant to run every few frames, not every frame.
 */
export function readQrCameraRecovery(image: Pixels): string | null {
  const { width, height } = image;
  const gray = contrastStretch(toGray(image));
  const sharp = unsharp(gray, width, height, 2.5, 2);
  return (
    readPixels(grayToPixels(sharp, width, height)) ??
    readPixels(adaptiveThreshold(sharp, width, height)) ??
    readPixels(otsu(unsharp(gray, width, height, 4, 3), width, height))
  );
}
