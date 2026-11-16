import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultDesign } from "./model.ts";
import { renderQrPng } from "./qr-png.server.ts";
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
});
