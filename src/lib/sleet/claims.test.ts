import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SOCIAL_HOSTS, YOUTUBE_HOSTS, allowedHttps, calendarDocument, httpsUrl, scanPlace } from "./claims.ts";
import { defaultDesign, emptyPayload, nativeContent, validateInput, type CodeInput } from "./model.ts";

function input(partial: Partial<CodeInput>): CodeInput {
  return {
    name: "Harbor",
    kind: "link",
    tracked: true,
    slug: "harbor",
    touchpointId: null,
    campaignId: null,
    payload: emptyPayload(),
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
    ...partial,
  };
}

describe("named destinations", () => {
  it("accepts YouTube and social hosts and rejects look-alikes", () => {
    assert.equal(allowedHttps("https://www.youtube.com/watch?v=abc", YOUTUBE_HOSTS), true);
    assert.equal(allowedHttps("https://youtu.be/abc", YOUTUBE_HOSTS), true);
    assert.equal(allowedHttps("http://youtube.com/watch?v=abc", YOUTUBE_HOSTS), false);
    assert.equal(allowedHttps("https://youtube.com.evil.test/watch", YOUTUBE_HOSTS), false);
    assert.equal(allowedHttps("https://x.com/sleet", SOCIAL_HOSTS), true);
    assert.equal(allowedHttps("https://facebook.com/sleet", SOCIAL_HOSTS), true);
    assert.equal(allowedHttps("https://not-facebook.com/sleet", SOCIAL_HOSTS), false);
    assert.equal(validateInput(input({ kind: "video", payload: { ...emptyPayload(), url: "https://youtu.be/abc" } }), "create"), null);
    assert.match(validateInput(input({ kind: "social", payload: { ...emptyPayload(), url: "https://evil.example" } }), "create") ?? "", /Facebook/);
    assert.match(validateInput(input({ kind: "place", payload: { ...emptyPayload(), placeName: "Shop", url: "http://maps.example" } }), "create") ?? "", /https/);
    assert.equal(validateInput(input({ kind: "place", payload: { ...emptyPayload(), placeName: "Shop", url: "https://maps.example/place" } }), "create"), null);
    assert.equal(httpsUrl("https://maps.example/place"), true);
  });

  it("keeps a tracked offer and place editable without a new slug", () => {
    const offer = input({
      kind: "offer",
      payload: { ...emptyPayload(), offerTitle: "Spring", offerCode: "SPRING10", url: "https://brand.example/offer" },
    });
    assert.equal(validateInput(offer, "create"), null);
    assert.equal(nativeContent("offer", { ...offer.payload, offerCode: "NEXT" }, { source: "", medium: "", campaign: "" }).includes("NEXT") || nativeContent("offer", { ...offer.payload, offerCode: "NEXT", url: "" }, { source: "", medium: "", campaign: "" }), "NEXT");
    const edited = nativeContent("place", { ...emptyPayload(), placeName: "Shop", url: "https://maps.example/new" }, { source: "", medium: "", campaign: "" });
    assert.equal(edited, "https://maps.example/new");
  });

  it("writes the calendar clock the user typed", () => {
    const timed = calendarDocument({ title: "Tasting", location: "Harbor", details: "", start: "2026-06-01T18:00", end: "2026-06-01T19:30" });
    assert.match(timed, /DTSTART:20260601T180000/);
    assert.match(timed, /DTEND:20260601T193000/);
    assert.equal(timed.includes("Z"), false);
    const day = calendarDocument({ title: "Fair", location: "", details: "", start: "2026-06-01", end: "2026-06-02" });
    assert.match(day, /DTSTART;VALUE=DATE:20260601/);
    assert.match(day, /DTEND;VALUE=DATE:20260602/);
    const half = calendarDocument({ title: "Fair", location: "", details: "", start: "2026-06-01T18:00", end: "" });
    assert.equal(half.includes("DTSTART"), false);
  });
});

describe("scan place", () => {
  it("keeps an edge city and ignores a language tag", () => {
    const headers = new Headers({ "x-vercel-ip-city": "Lagos", "x-vercel-ip-country": "NG", "accept-language": "en-GB" });
    assert.deepEqual(scanPlace(headers), { country: "NG", region: "", city: "Lagos" });
    const languageOnly = new Headers({ "accept-language": "en-GB" });
    assert.deepEqual(scanPlace(languageOnly), { country: "", region: "", city: "" });
  });
});
