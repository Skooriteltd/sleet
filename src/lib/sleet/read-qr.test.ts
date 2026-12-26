import assert from "node:assert/strict";
import { describe, it } from "node:test";
import jsQR from "jsqr";
import QRCode from "qrcode";
import {
  cropRegions,
  readQr,
  readQrCameraRecovery,
  readQrEnhanced,
  type Pixels,
} from "./read-qr.ts";
import { scaleToEdge } from "./qr-enhance.ts";

const TEXT = "https://getsleet.vercel.app/r/scan-test";

type Rgb = [number, number, number];

/** Render a real QR code from Sleet's own generator into RGBA pixels. */
function renderQr(
  text: string,
  opts: { scale?: number; quiet?: number; dark?: Rgb; light?: Rgb } = {},
): Pixels {
  const { scale = 8, quiet = 4, dark = [0, 0, 0], light = [255, 255, 255] } = opts;
  const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const dim = (size + quiet * 2) * scale;
  const data = new Uint8ClampedArray(dim * dim * 4);
  for (let p = 0; p < dim * dim; p += 1) {
    data[p * 4] = light[0];
    data[p * 4 + 1] = light[1];
    data[p * 4 + 2] = light[2];
    data[p * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!qr.modules.get(x, y)) continue;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const i = (((y + quiet) * scale + dy) * dim + (x + quiet) * scale + dx) * 4;
          data[i] = dark[0];
          data[i + 1] = dark[1];
          data[i + 2] = dark[2];
        }
      }
    }
  }
  return { data, width: dim, height: dim };
}

/** Separable Gaussian blur, the same softening a missed focus produces. */
function gaussianBlur(image: Pixels, sigma: number): Pixels {
  if (sigma <= 0) return image;
  const radius = Math.ceil(sigma * 3);
  const kernel: number[] = [];
  let sum = 0;
  for (let i = -radius; i <= radius; i += 1) {
    const v = Math.exp(-(i * i) / (2 * sigma * sigma));
    kernel.push(v);
    sum += v;
  }
  const k = kernel.map((v) => v / sum);
  const { width: w, height: h } = image;
  const tmp = new Float32Array(w * h * 3);
  const out = new Uint8ClampedArray(image.data.length);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let acc = 0;
        for (let i = -radius; i <= radius; i += 1) {
          const xx = Math.max(0, Math.min(w - 1, x + i));
          acc += image.data[(y * w + xx) * 4 + c] * k[i + radius];
        }
        tmp[(y * w + x) * 3 + c] = acc;
      }
    }
  }
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      for (let c = 0; c < 3; c += 1) {
        let acc = 0;
        for (let i = -radius; i <= radius; i += 1) {
          const yy = Math.max(0, Math.min(h - 1, y + i));
          acc += tmp[(yy * w + x) * 3 + c] * k[i + radius];
        }
        out[(y * w + x) * 4 + c] = acc;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  }
  return { data: out, width: w, height: h };
}

/** Diagonal lighting falloff, like a shadow across a printed code. */
function shadowGradient(image: Pixels, minFactor: number): Pixels {
  const out = new Uint8ClampedArray(image.data);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const f = 1 - (1 - minFactor) * ((x / image.width) * 0.6 + (y / image.height) * 0.4);
      const i = (y * image.width + x) * 4;
      out[i] *= f;
      out[i + 1] *= f;
      out[i + 2] *= f;
    }
  }
  return { data: out, width: image.width, height: image.height };
}

/** A desktop or phone screenshot with a small code placed at (px, py). */
function screenshot(width: number, height: number, qr: Pixels, px: number, py: number): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const band = y < 60 ? 40 : (x * 7 + y * 3) % 97 < 4 ? 120 : 235;
      data[i] = band;
      data[i + 1] = band + 5;
      data[i + 2] = band + 10;
      data[i + 3] = 255;
    }
  }
  for (let y = 0; y < qr.height; y += 1) {
    for (let x = 0; x < qr.width; x += 1) {
      const s = (y * qr.width + x) * 4;
      const d = ((y + py) * width + x + px) * 4;
      data[d] = qr.data[s];
      data[d + 1] = qr.data[s + 1];
      data[d + 2] = qr.data[s + 2];
    }
  }
  return { data, width, height };
}

/** The previous single-pass reader: jsQR without inversion. */
function legacyRead(image: Pixels): string | null {
  return (
    jsQR(image.data, image.width, image.height, {
      inversionAttempts: "dontInvert",
    })?.data?.trim() || null
  );
}

async function enhanced(image: Pixels): Promise<string | null> {
  const hit = await readQrEnhanced(image, { native: false });
  return hit?.text ?? null;
}

describe("fast reader", () => {
  it("reads a standard dark-on-light code", () => {
    const img = renderQr(TEXT);
    assert.equal(readQr(img.data, img.width, img.height), TEXT);
  });

  it("reads an inverted light-on-dark code (Night palette)", () => {
    const img = renderQr(TEXT, { dark: [245, 245, 245], light: [17, 19, 24] });
    assert.equal(legacyRead(img), null);
    assert.equal(readQr(img.data, img.width, img.height), TEXT);
  });

  it("returns null for empty or malformed buffers", () => {
    assert.equal(readQr(new Uint8ClampedArray(0), 0, 0), null);
    assert.equal(readQr(new Uint8ClampedArray(16), 100, 100), null);
  });
});

describe("enhanced reader", () => {
  it("reads standard and inverted codes", async () => {
    assert.equal(await enhanced(renderQr(TEXT)), TEXT);
    assert.equal(
      await enhanced(renderQr(TEXT, { dark: [245, 245, 245], light: [17, 19, 24] })),
      TEXT,
    );
  });

  it("recovers Gaussian-blurred codes that a single jsQR pass misses", async () => {
    const cases: Array<[number, number]> = [
      [4, 2.0],
      [4, 2.4],
      [4, 2.8],
      [6, 3.0],
      [6, 3.6],
      [6, 4.2],
      [8, 3.2],
      [8, 4.0],
      [8, 4.8],
    ];
    let recovered = 0;
    for (const [scale, sigma] of cases) {
      const img = gaussianBlur(renderQr(TEXT, { scale }), sigma);
      const legacy = legacyRead(img);
      const hit = await enhanced(img);
      if (legacy === null && hit === TEXT) recovered += 1;
      assert.equal(hit, TEXT, `blur scale ${scale} sigma ${sigma}`);
    }
    // Most of these are beyond the old reader; make sure the gain is real.
    assert.ok(recovered >= 6, `recovered ${recovered} blurred codes the old reader missed`);
  });

  it("recovers a blurred inverted code", async () => {
    const img = gaussianBlur(
      renderQr(TEXT, { scale: 6, dark: [240, 240, 240], light: [20, 20, 24] }),
      3,
    );
    assert.equal(await enhanced(img), TEXT);
  });

  it("recovers washed-out, low-contrast codes", async () => {
    for (const [dark, light] of [
      [150, 200],
      [170, 195],
    ] as const) {
      const img = renderQr(TEXT, { dark: [dark, dark, dark], light: [light, light, light] });
      assert.equal(await enhanced(img), TEXT, `contrast ${dark}/${light}`);
    }
  });

  it("recovers low-contrast codes under a shadow gradient", async () => {
    for (const minFactor of [0.6, 0.45, 0.3]) {
      const img = shadowGradient(
        renderQr(TEXT, { scale: 6, dark: [140, 140, 140], light: [190, 190, 190] }),
        minFactor,
      );
      assert.equal(await enhanced(img), TEXT, `shadow ${minFactor}`);
    }
  });

  it("finds a small code inside a large screenshot", async () => {
    const small = renderQr(TEXT, { scale: 5 });
    const desktop = screenshot(1280, 800, small, 1280 - small.width - 30, 800 - small.height - 30);
    assert.equal(await enhanced(desktop), TEXT);
    const tiny = renderQr(TEXT, { scale: 3 });
    assert.equal(await enhanced(screenshot(1920, 1080, tiny, 1700, 900)), TEXT);
    assert.equal(await enhanced(screenshot(1170, 2532, small, 60, 2100)), TEXT);
  });

  it("finds a small blurred code in a screenshot corner via crops", async () => {
    const small = gaussianBlur(renderQr(TEXT, { scale: 4 }), 1.6);
    const shot = screenshot(1600, 1000, small, 1600 - small.width - 20, 20);
    assert.equal(await enhanced(shot), TEXT);
  });

  it("returns null, within its time budget, when there is no code", async () => {
    const blank = screenshot(
      1920,
      1080,
      { data: new Uint8ClampedArray(4), width: 0, height: 0 },
      0,
      0,
    );
    const started = Date.now();
    assert.equal(await readQrEnhanced(blank, { native: false, budgetMs: 8000 }), null);
    assert.ok(Date.now() - started < 15000);
  });

  it("uses the native detector when the browser provides one", async () => {
    const g = globalThis as { BarcodeDetector?: unknown };
    const previous = g.BarcodeDetector;
    g.BarcodeDetector = class {
      async detect() {
        return [{ rawValue: "https://native.example" }];
      }
    };
    try {
      const blank = { data: new Uint8ClampedArray(64 * 64 * 4).fill(255), width: 64, height: 64 };
      const hit = await readQrEnhanced(blank, { source: {} });
      assert.deepEqual(hit, { text: "https://native.example", pass: "native" });
    } finally {
      if (previous === undefined) delete g.BarcodeDetector;
      else g.BarcodeDetector = previous;
    }
  });

  it("plans overlapping crops only for large pictures", () => {
    assert.equal(cropRegions(400, 300).length, 0);
    assert.ok(cropRegions(1280, 800).length >= 5);
  });
});

describe("camera recovery", () => {
  it("locks onto a slightly out-of-focus frame the fast reader misses", () => {
    const blurred = gaussianBlur(renderQr(TEXT, { scale: 6 }), 3);
    const frame = scaleToEdge(blurred, 480);
    assert.equal(readQr(frame.data, frame.width, frame.height), null);
    assert.equal(readQrCameraRecovery(frame), TEXT);
  });
});
