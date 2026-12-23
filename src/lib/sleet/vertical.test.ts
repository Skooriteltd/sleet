import assert from "node:assert/strict";
import { describe, it } from "node:test";
import QRCode from "qrcode";
import { inviteIssue, ownerDenied, writeDenied } from "./access.ts";
import { emptyPayload, switchBlocked, switchIssue, validateInput, type CodeInput } from "./model.ts";
import { fillHours } from "./report.ts";
import { frameSize, readQr } from "./read-qr.ts";
import { defaultDesign } from "./model.ts";

function base(over: Partial<CodeInput> = {}): CodeInput {
  return {
    name: "Carton",
    kind: "link",
    tracked: true,
    slug: "",
    touchpointId: null,
    campaignId: null,
    payload: { ...emptyPayload(), url: "https://brand.example" },
    design: defaultDesign(),
    iosUrl: "",
    androidUrl: "",
    desktopUrl: "",
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    expiresAt: null,
    activeFrom: null,
    scanLimit: null,
    expiredMessage: "",
    tags: "",
    passwordAction: "keep",
    password: "",
    gtin: "",
    gs1Lot: "",
    gs1Serial: "",
    routes: [],
    fenceLat: null,
    fenceLng: null,
    fenceRadiusM: null,
    ...over,
  };
}

describe("hour of day", () => {
  it("keeps empty hours so two times on one day stay apart", () => {
    const hours = fillHours([{ hour: 0, scans: 1 }, { hour: 23, scans: 2 }]);
    assert.equal(hours.length, 24);
    assert.equal(hours[0].scans, 1);
    assert.equal(hours[12].scans, 0);
    assert.equal(hours[23].scans, 2);
  });
});

describe("scheduled destination", () => {
  it("accepts one future URL and refuses a second while one is waiting", () => {
    assert.equal(validateInput(base({ nextUrl: "https://brand.example/next", switchAt: "2099-01-01T00:00:00.000Z" }), "update"), null);
    assert.match(validateInput(base({ tracked: false, nextUrl: "https://brand.example/next", switchAt: "2099-01-01T00:00:00.000Z" }), "update") ?? "", /tracked link/);
    assert.match(validateInput(base({ nextUrl: "https://brand.example/next", switchAt: null }), "update") ?? "", /time/);
    assert.match(switchBlocked({ nextUrl: "https://brand.example/a", switchAt: "2099-01-01T00:00:00.000Z" }, { nextUrl: "https://brand.example/b", switchAt: "2099-02-01T00:00:00.000Z" }) ?? "", /waiting/);
    assert.equal(switchBlocked({ nextUrl: "https://brand.example/a", switchAt: "2099-01-01T00:00:00.000Z" }, { nextUrl: "", switchAt: null }), null);
  });

  it("keeps a YouTube switch on YouTube", () => {
    const video = base({
      kind: "video",
      payload: { ...emptyPayload(), url: "https://youtu.be/abc" },
      nextUrl: "https://evil.example/clip",
      switchAt: "2099-01-01T00:00:00.000Z",
    });
    assert.match(switchIssue(video) ?? "", /YouTube/);
  });
});

describe("workspace role", () => {
  it("lets an editor write, stops a viewer, and keeps the host with the owner", () => {
    assert.equal(writeDenied("editor"), null);
    assert.match(writeDenied("viewer") ?? "", /cannot change/);
    assert.match(ownerDenied("editor") ?? "", /owner/);
    assert.equal(ownerDenied("owner"), null);
    assert.match(inviteIssue({ email: "owner@brand.example", ownerEmail: "owner@brand.example", role: "viewer" }) ?? "", /owner/);
    assert.equal(inviteIssue({ email: "ada@brand.example", ownerEmail: "owner@brand.example", role: "editor" }), null);
  });
});

describe("on-device decode", () => {
  it("reads a fixture image without a network call", () => {
    const text = "https://brand.example/harbor";
    const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const quiet = 4;
    const scale = 4;
    const dim = (size + quiet * 2) * scale;
    const data = new Uint8ClampedArray(dim * dim * 4);
    data.fill(255);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!qr.modules.get(x, y)) continue;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const px = (x + quiet) * scale + dx;
            const py = (y + quiet) * scale + dy;
            const index = (py * dim + px) * 4;
            data[index] = 0;
            data[index + 1] = 0;
            data[index + 2] = 0;
          }
        }
      }
    }
    assert.equal(readQr(data, dim, dim), text);
    assert.deepEqual(frameSize(1920, 1080, 480), { width: 480, height: 270 });
    assert.deepEqual(frameSize(120, 80, 480), { width: 120, height: 80 });
    assert.deepEqual(frameSize(0, 400), { width: 0, height: 0 });
  });
});
