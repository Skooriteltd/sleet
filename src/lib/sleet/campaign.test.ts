import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { campaignIssue, inheritStatus, stateMessage } from "./campaign.ts";

const now = Date.parse("2026-06-01T00:00:00Z");

describe("campaign inheritance", () => {
  it("leaves a symbol alone when it has no campaign", () => {
    assert.equal(inheritStatus("active", null, now), "active");
    assert.equal(inheritStatus("paused", null, now), "paused");
  });

  it("pauses every live member when the campaign is paused", () => {
    const campaign = { status: "paused" as const, startsAt: null, expiresAt: null };
    assert.equal(inheritStatus("active", campaign, now), "paused");
    assert.equal(inheritStatus("scheduled", campaign, now), "paused");
    assert.equal(inheritStatus("expired", campaign, now), "expired");
    assert.equal(inheritStatus("archived", campaign, now), "archived");
    assert.equal(inheritStatus("paused", { status: "active", startsAt: null, expiresAt: null }, now), "paused");
  });

  it("uses the sooner end and the later start", () => {
    const open = { status: "active" as const, startsAt: "2026-07-01T00:00:00Z", expiresAt: "2026-08-01T00:00:00Z" };
    assert.equal(inheritStatus("active", open, now), "scheduled");
    const ended = { status: "active" as const, startsAt: "2026-01-01T00:00:00Z", expiresAt: "2026-05-01T00:00:00Z" };
    assert.equal(inheritStatus("active", ended, now), "expired");
    assert.equal(inheritStatus("scheduled", ended, now), "expired");
  });

  it("rejects a window that ends before it starts", () => {
    assert.equal(
      campaignIssue({
        name: "Spring",
        status: "active",
        startsAt: "2026-08-01T00:00:00Z",
        expiresAt: "2026-07-01T00:00:00Z",
        pausedMessage: "",
        scheduledMessage: "",
        expiredMessage: "",
        fenceLat: null,
        fenceLng: null,
        fenceRadiusM: null,
      }),
      "The start must be before the expiry.",
    );
    assert.equal(campaignIssue({ name: "  ", status: "active", startsAt: null, expiresAt: null, pausedMessage: "", scheduledMessage: "", expiredMessage: "", fenceLat: null, fenceLng: null, fenceRadiusM: null }), "Name the campaign.");
    assert.equal(campaignIssue({ name: "Spring", status: "active", startsAt: null, expiresAt: null, pausedMessage: "", scheduledMessage: "", expiredMessage: "", fenceLat: 6.45, fenceLng: null, fenceRadiusM: 200 }), "A fence needs a latitude, a longitude, and a radius.");
    assert.equal(stateMessage("paused", { paused: "Hold on.", scheduled: "Soon.", expired: "Over." }), "Hold on.");
    assert.equal(stateMessage("scheduled", { paused: "Hold on.", scheduled: "Soon.", expired: "Over." }), "Soon.");
    assert.equal(stateMessage("active", { paused: "Hold on.", scheduled: "Soon.", expired: "Over." }), "");
  });
});
