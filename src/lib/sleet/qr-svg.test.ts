import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { describe, it } from "node:test";
import { Resvg } from "@resvg/resvg-js";
import jsQR from "jsqr";
import { defaultDesign } from "./model.ts";
import { renderQrPng } from "./qr-png.server.ts";
import { renderQrPdf, pdfPathCount, svgShapes } from "./qr-pdf.ts";
import { renderQrSvg } from "./qr-svg.ts";

describe("styled symbols", () => {
  it("draws square modules without dots, and dots when asked", async () => {
    const square = await renderQrSvg("https://brand.example", defaultDesign());
    assert.equal(square.includes("<circle "), false);
    const dots = await renderQrSvg("https://brand.example", { ...defaultDesign(), modules: "dot", frame: "none" });
    assert.equal(dots.includes("<circle "), true);
    const diamond = await renderQrSvg("https://brand.example", { ...defaultDesign(), modules: "diamond", frame: "none" });
    assert.equal(diamond.includes("<polygon "), true);
  });

  it("paints the eyes separately and prints the caption into the file", async () => {
    const svg = await renderQrSvg("https://brand.example", { ...defaultDesign(), eye: "#0f6e56", frame: "banner", label: "OPEN" });
    assert.equal(svg.includes("#0f6e56"), true);
    assert.equal(svg.includes("OPEN"), true);
  });

  it("embeds a png mark and ignores anything else", async () => {
    const logo = `data:image/png;base64,${"A".repeat(32)}`;
    const marked = await renderQrSvg("https://brand.example", { ...defaultDesign(), logo });
    assert.equal(marked.includes("<image "), true);
    const junk = await renderQrSvg("https://brand.example", { ...defaultDesign(), logo: "https://evil.example/x.png" });
    assert.equal(junk.includes("<image "), false);
    const script = await renderQrSvg("https://brand.example", { ...defaultDesign(), label: "<script>alert(1)</script>" });
    assert.equal(script.includes("<script"), false);
  });

  it("decodes a square margin-4 png back to the same text", async () => {
    const text = "https://brand.example/r/harbor";
    const design = { ...defaultDesign(), frame: "none" as const, margin: 4, modules: "square" as const, logo: "" };
    const svg = await renderQrSvg(text, design);
    const rendered = new Resvg(svg, { fitTo: { mode: "width", value: 640 }, font: { loadSystemFonts: false } }).render();
    const code = jsQR(new Uint8ClampedArray(rendered.pixels), rendered.width, rendered.height);
    assert.equal(code?.data, text);
    const png = await renderQrPng(text, design);
    assert.equal(png[0], 0x89);
    assert.equal(png[1], 0x50);
    assert.equal(png[2], 0x4e);
    assert.equal(png[3], 0x47);
  });

  it("draws the png from that svg, so a banner is not a square", async () => {
    const png = await renderQrPng("https://brand.example", { ...defaultDesign(), frame: "banner", label: "OPEN" });
    assert.equal(png[0], 0x89);
    assert.equal(png[1], 0x50);
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    assert.ok(height > width);
  });

  it("writes one pdf page whose paths match the svg shapes", async () => {
    const svg = await renderQrSvg("https://brand.example/r/harbor", { ...defaultDesign(), frame: "none" });
    const pdfBytes = renderQrPdf(svg);
    const pdf = new TextDecoder().decode(pdfBytes);
    assert.equal(pdf.includes("/Count 1"), true);
    assert.equal((pdf.match(/\/Type \/Page\b/g) ?? []).length, 1);
    assert.equal(pdfPathCount(pdf), svgShapes(svg).length);
    assert.ok(svgShapes(svg).length > 20);
  });

  it("decodes the png bytes a customer downloads", () => {
    return renderQrPng("https://brand.example/r/harbor", { ...defaultDesign(), frame: "none", margin: 4, modules: "square", logo: "" }).then((png) => {
      const image = decodePng(png);
      const hit = jsQR(image.data, image.width, image.height);
      assert.equal(hit?.data, "https://brand.example/r/harbor");
    });
  });
});

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  if (pb <= pc) return up;
  return upLeft;
}

/** Enough of a PNG reader to scan the file we ship. Color type 2 or 6, 8-bit, not interlaced. */
function decodePng(png: Uint8Array): { width: number; height: number; data: Uint8ClampedArray } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  let offset = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const parts: Uint8Array[] = [];
  while (offset + 12 <= png.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(png[offset + 4] ?? 0, png[offset + 5] ?? 0, png[offset + 6] ?? 0, png[offset + 7] ?? 0);
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      const bit = png[offset + 16];
      const color = png[offset + 17];
      const interlace = png[offset + 20];
      if (bit !== 8 || interlace !== 0 || (color !== 2 && color !== 6)) throw new Error(`unsupported png ${bit}/${color}/${interlace}`);
      channels = color === 2 ? 3 : 4;
    } else if (type === "IDAT") {
      parts.push(data);
    } else if (type === "IEND") break;
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts.map((part) => Buffer.from(part))));
  const stride = width * channels;
  const out = new Uint8ClampedArray(width * height * 4);
  let src = 0;
  let prev = new Uint8Array(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[src] ?? 0;
    src += 1;
    const row = raw.subarray(src, src + stride);
    src += stride;
    const cur = new Uint8Array(stride);
    for (let i = 0; i < stride; i += 1) {
      const left = i >= channels ? cur[i - channels] ?? 0 : 0;
      const up = prev[i] ?? 0;
      const upLeft = i >= channels ? prev[i - channels] ?? 0 : 0;
      const sample = row[i] ?? 0;
      let value = sample;
      if (filter === 1) value = sample + left;
      else if (filter === 2) value = sample + up;
      else if (filter === 3) value = sample + Math.floor((left + up) / 2);
      else if (filter === 4) value = sample + paeth(left, up, upLeft);
      cur[i] = value & 255;
    }
    for (let x = 0; x < width; x += 1) {
      const i = x * channels;
      const o = (y * width + x) * 4;
      out[o] = cur[i] ?? 0;
      out[o + 1] = cur[i + 1] ?? 0;
      out[o + 2] = cur[i + 2] ?? 0;
      out[o + 3] = channels === 4 ? cur[i + 3] ?? 255 : 255;
    }
    prev = cur;
  }
  return { width, height, data: out };
}
