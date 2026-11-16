import { Resvg } from "@resvg/resvg-js";
import type { Design } from "./model";
import { renderQrSvg } from "./qr-svg.ts";

/** PNG of the same drawing as the SVG, including the frame, modules, and mark. */
export async function renderQrPng(text: string, design: Design): Promise<Uint8Array> {
  const raw = await renderQrSvg(text || "sleet", design);
  const box = raw.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  const width = Number(box?.[1] ?? 0) || 512;
  const height = Number(box?.[2] ?? 0) || width;
  const svg = raw.includes(" width=") ? raw : raw.replace("<svg ", `<svg width="${width}" height="${height}" `);
  const scale = 1024 / Math.max(width, height);
  const png = new Resvg(svg, {
    fitTo: { mode: "width", value: Math.max(1, Math.round(width * scale)) },
    font: { loadSystemFonts: false },
  }).render().asPng();
  return new Uint8Array(png);
}
