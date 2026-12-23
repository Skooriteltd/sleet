import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isPlatformAdmin, printHost } from "./hosts.ts";
import { crc32, packetBase, packetImages, pressDownload, printMark, printSheet, runManifest, splitPrintRun, storeZip } from "./print.ts";

describe("print mark", () => {
  it("is ready only when a tracked symbol encodes a verified host", () => {
    assert.equal(printMark({ tracked: true, domainStatus: "platform" }).ready, true);
    assert.match(printMark({ tracked: true, domainStatus: "platform" }).reason, /Sleet hostname/);
    assert.equal(printMark({ tracked: true, domainStatus: "verified", margin: 2 }).ready, false);
    assert.match(printMark({ tracked: true, domainStatus: "verified", margin: 2 }).reason, /quiet zone/i);
    assert.equal(printMark({ tracked: true, domainStatus: "platform", margin: 4 }).ready, true);
    const pending = printMark({ tracked: true, domainStatus: "pending" });
    assert.equal(pending.ready, false);
    assert.match(pending.reason, /pending/);
    assert.match(printMark({ tracked: true, domainStatus: "none" }).reason, /No print host/);
    assert.match(printMark({ tracked: true, domainStatus: "" }).reason, /No print host/);
    const baked = printMark({ tracked: false, domainStatus: "verified" });
    assert.equal(baked.ready, false);
    assert.match(baked.reason, /static/);
    assert.match(baked.reason, /cannot be changed/);
    assert.equal(printHost({ domainStatus: "none", domainHost: "", platformHost: "" }).host, "https://sleet.live");
    assert.equal(printHost({ domainStatus: "verified", domainHost: "go.brand.com", platformHost: "sleet.live" }).source, "custom");
    assert.equal(printHost({ domainStatus: "none", domainHost: "", platformHost: "go.sleet.live" }).host, "https://go.sleet.live");
    assert.equal(isPlatformAdmin("user-1", "ada@example.com", ""), false);
    assert.equal(isPlatformAdmin("user-1", "ada@example.com", "ada@example.com"), true);
    assert.equal(isPlatformAdmin("user-1", "", "user-1"), true);
    const file = pressDownload({ tracked: true, domainStatus: "platform", host: "https://sleet.live" });
    assert.equal(file.serve, true);
  });
});

describe("printer packet", () => {
  it("names the inked value, the path, and the rules, and nothing else", () => {
    const sheet = printSheet({
      name: "Harbor",
      mark: printMark({ tracked: true, domainStatus: "none" }),
      inked: "https://preview.example/r/harbor",
      path: "/r/harbor",
      gtin: "00000096385074",
      lot: "LOT-1",
      serial: "",
      lines: [{ label: "Product page", value: "https://brand.example/pip" }],
    });
    assert.match(sheet, /Not for print/);
    assert.match(sheet, /https:\/\/preview\.example\/r\/harbor/);
    assert.match(sheet, /\/r\/harbor/);
    assert.match(sheet, /00000096385074/);
    assert.match(sheet, /LOT-1/);
    assert.match(sheet, /Product page: https:\/\/brand\.example\/pip/);
    assert.equal(sheet.includes("fingerprint"), false);
    assert.equal(sheet.includes("slt_"), false);
  });

  it("stores files uncompressed so a printer can open the zip", () => {
    assert.equal(crc32(new TextEncoder().encode("hello")), 0x3610a686);
    const body = new TextEncoder().encode("inked");
    const zip = storeZip([{ name: "harbor.txt", data: body }]);
    assert.equal(zip[0], 0x50);
    assert.equal(zip[1], 0x4b);
    const text = new TextDecoder().decode(zip);
    assert.match(text, /harbor\.txt/);
    assert.match(text, /inked/);
  });
});

describe("print run", () => {
  it("packs only tracked symbols on a verified host and names the rest without a URL", () => {
    const codes = [
      { id: "a", name: "Harbor", tracked: true },
      { id: "b", name: "Lobby card", tracked: false },
      { id: "c", name: "Window", tracked: true },
    ];
    const heldRun = splitPrintRun(codes, "pending");
    assert.equal(heldRun.ready.length, 0);
    assert.equal(heldRun.held.length, 3);
    const run = splitPrintRun(codes, "verified");
    assert.deepEqual(run.ready.map((code) => code.name), ["Harbor", "Window"]);
    assert.equal(run.held[0]?.name, "Lobby card");
    assert.match(run.held[0]?.mark.reason ?? "", /static/);
    const used = new Set<string>();
    assert.equal(packetBase("Harbor", used), "harbor");
    assert.equal(packetBase("Harbor!", used), "harbor-2");
    const sheet = runManifest({
      placement: "North window",
      host: "https://go.brand.com",
      ready: [{ name: "Harbor", path: "/r/harbor" }],
      held: [{ name: "Lobby card", reason: "This symbol is static. The content is in the ink and cannot be changed later." }],
    });
    assert.match(sheet, /Harbor: https:\/\/go\.brand\.com\/r\/harbor/);
    assert.match(sheet, /Lobby card: This symbol is static/);
    assert.equal(sheet.includes("preview"), false);
    assert.equal(sheet.includes("fingerprint"), false);
  });

  it("will not serve a tracked image until a host exists", () => {
    const pending = pressDownload({ tracked: true, domainStatus: "pending", host: "" });
    assert.equal(pending.serve, false);
    if (!pending.serve) assert.match(pending.reason, /pending/);
    const ready = pressDownload({ tracked: true, domainStatus: "verified", host: "https://go.brand.com" });
    assert.deepEqual(ready, { serve: true, header: "ready", reason: "The file encodes your hostname." });
    const baked = pressDownload({ tracked: false, domainStatus: "verified", host: "https://go.brand.com" });
    assert.equal(baked.serve, true);
    if (baked.serve) assert.equal(baked.header, "static");
    const missing = pressDownload({ tracked: true, domainStatus: "verified", host: "" });
    assert.equal(missing.serve, false);
    assert.equal(packetImages({ tracked: true, domainStatus: "pending" }), false);
    assert.equal(packetImages({ tracked: true, domainStatus: "verified" }), true);
    assert.equal(packetImages({ tracked: false, domainStatus: "none" }), true);
  });
});
