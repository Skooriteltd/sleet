import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { defaultDesign, effectiveStatus, emptyPayload, hasScope, validateInput, type CodeInput } from "./model.ts";
import { decodeCursor, encodeCursor } from "./page.ts";
import { httpRedirect, pendingWebhookIds, webhookBackoffSeconds, webhookEnvelope, withDelivered } from "./rules.ts";

function link(over: Partial<CodeInput> = {}): CodeInput {
  return {
    name: "Carton",
    kind: "link",
    tracked: true,
    slug: "",
    touchpointId: null,
    campaignId: null,
    payload: { ...emptyPayload(), url: "https://brand.example/spring" },
    design: defaultDesign(),
    iosUrl: "",
    androidUrl: "",
    desktopUrl: "",
    utmSource: "print",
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

const code = {
  iosUrl: "https://brand.example/ios",
  androidUrl: "javascript:alert(1)",
  desktopUrl: "https://brand.example/desk",
  payload: { ...emptyPayload(), url: "https://brand.example/fallback" },
};

describe("scopes", () => {
  it("lets a write key read, and refuses the other way", () => {
    assert.equal(hasScope(["codes:write"], "codes:read"), true);
    assert.equal(hasScope(["codes:read"], "codes:write"), false);
    assert.equal(hasScope(["analytics:detail"], "analytics:read"), true);
    assert.equal(hasScope(["analytics:read"], "analytics:detail"), false);
  });
});

describe("redirects", () => {
  it("routes by device and refuses a non-http destination", () => {
    const utm = { source: "print", medium: "", campaign: "" };
    assert.equal(httpRedirect(code, { os: "iOS", device: "mobile" }, utm), "https://brand.example/ios?utm_source=print");
    assert.equal(httpRedirect(code, { os: "Android", device: "mobile" }, utm), null);
    assert.equal(httpRedirect(code, { os: "macOS", device: "desktop" }, utm), "https://brand.example/desk?utm_source=print");
  });
});

describe("gate and cap", () => {
  it("does not burn the scan cap on denied visits", () => {
    const row = { status: "active" as const, expiresAt: null, activeFrom: null, scanLimit: 10, scanCount: 40, capCount: 3 };
    assert.equal(effectiveStatus(row), "active");
    assert.equal(effectiveStatus({ ...row, capCount: 10 }), "expired");
  });

  it("rejects a short gate password", () => {
    assert.equal(validateInput(link({ passwordAction: "set", password: "short" }), "create"), "Password must be at least 8 characters.");
    assert.equal(validateInput(link({ passwordAction: "set", password: "long-enough" }), "create"), null);
  });
});

describe("webhook retry", () => {
  it("backs off and then gives up", () => {
    assert.equal(webhookBackoffSeconds(1), 30);
    assert.equal(webhookBackoffSeconds(4), 1800);
    assert.equal(webhookBackoffSeconds(5), null);
  });

  it("does not send an event again to an endpoint that already accepted it", () => {
    const payload = withDelivered({ id: "evt_1", data: { ok: true } }, ["wh_a"]);
    assert.deepEqual(pendingWebhookIds(["wh_a", "wh_b"], ["wh_a"]), ["wh_b"]);
    const next = withDelivered(payload, ["wh_a", "wh_b"]);
    assert.deepEqual(next._delivered, ["wh_a", "wh_b"]);
    const mailed = webhookEnvelope("scan.recorded", next, "2026-01-01T00:00:00.000Z", "evt_fallback");
    assert.equal(mailed.id, "evt_1");
    assert.equal(mailed.body.includes("_delivered"), false);
    assert.equal(mailed.body.includes("wh_a"), false);
    assert.match(mailed.body, /"data":\{"ok":true\}/);
  });
});

describe("cursors", () => {
  it("round-trips and rejects junk", () => {
    const cursor = encodeCursor("2026-01-02T03:04:05.000Z", "code_abc");
    assert.deepEqual(decodeCursor(cursor), { time: "2026-01-02T03:04:05.000Z", id: "code_abc" });
    assert.equal(decodeCursor("not-a-cursor"), null);
  });
});
