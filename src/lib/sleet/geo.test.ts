import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { activeFence, distanceMeters, fenceIssue, insideFence } from "./geo.ts";

describe("geofence", () => {
  it("measures about 111 metres per thousandth of a degree of latitude", () => {
    const metres = distanceMeters({ lat: 0, lng: 0 }, { lat: 0.001, lng: 0 });
    assert.ok(metres > 100 && metres < 120);
  });

  it("accepts a point inside the circle and refuses one outside", () => {
    const fence = { lat: 6.45, lng: 3.4, radiusM: 200 };
    assert.equal(insideFence({ lat: 6.4504, lng: 3.4 }, fence), true);
    assert.equal(insideFence({ lat: 6.46, lng: 3.4 }, fence), false);
  });

  it("requires the whole circle, and only on a tracked symbol", () => {
    assert.equal(fenceIssue(null, null, null, true), null);
    assert.equal(fenceIssue(6.45, null, 200, true), "A fence needs a latitude, a longitude, and a radius.");
    assert.equal(fenceIssue(6.45, 3.4, 200, false), "A fence only works on a tracked symbol.");
    assert.equal(fenceIssue(6.45, 3.4, 10, true), "Radius must be between 50 and 500,000 metres.");
    const inherited = activeFence({ lat: null, lng: null, radiusM: null }, { lat: 6.45, lng: 3.4, radiusM: 200 });
    assert.equal(inherited?.fromCampaign, true);
    const own = activeFence({ lat: 6.5, lng: 3.4, radiusM: 80 }, { lat: 6.45, lng: 3.4, radiusM: 200 });
    assert.equal(own?.fence.radiusM, 80);
    assert.equal(own?.fromCampaign, false);
  });
});
