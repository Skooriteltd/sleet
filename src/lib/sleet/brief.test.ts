import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { digestDue, digestLetter, scanStory, utcWeekStart, weeklySendToday } from "./brief.ts";

describe("scan story", () => {
  it("says when, where, and how without a network address", () => {
    const story = scanStory({
      scannedAt: "2026-12-25T14:05:00.000Z",
      device: "mobile",
      os: "iOS",
      browser: "Safari",
      isUnique: true,
      outcome: "redirect",
      city: "Lagos",
      region: "LA",
      country: "NG",
      routeKey: "ios",
    });
    assert.match(story.line, /25 Dec/);
    assert.match(story.line, /Lagos/);
    assert.match(story.line, /First visit/);
    assert.match(story.line, /opened the destination/);
    assert.match(story.line, /iPhone/);
    assert.equal(story.line.toLowerCase().includes("fingerprint"), false);
  });

  it("does not invent a place", () => {
    const story = scanStory({
      scannedAt: "not-a-date",
      device: "",
      os: "",
      browser: "",
      isUnique: false,
      outcome: "paused",
      city: "",
      region: "",
      country: "",
      routeKey: "",
    });
    assert.match(story.where, /did not send a place/);
    assert.match(story.how, /Return visit/);
    assert.match(story.how, /paused/);
  });
});

describe("weekly summary", () => {
  it("is due until this Monday has been sent", () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    assert.equal(utcWeekStart(now), "2026-12-21");
    assert.equal(digestDue(null, now), true);
    assert.equal(digestDue("2026-12-20", now), true);
    assert.equal(digestDue("2026-12-21", now), false);
  });

  it("sends the weekly letter only on the chosen weekday", () => {
    const tuesday = new Date("2026-12-22T12:00:00.000Z");
    assert.equal(weeklySendToday(5, tuesday), false);
    assert.equal(weeklySendToday(2, tuesday), true);
  });

  it("states the four lines and refuses a visit list", () => {
    const letter = digestLetter({
      workspace: "North",
      windowLabel: "18–24 Dec 2026",
      scans: 12,
      unique: 9,
      rate: "20%",
      yieldText: null,
      trend: "+50% versus the previous seven days.",
      place: "Lagos, Nigeria",
      unplaced: 1,
      reviews: 0,
      signups: 2,
      carts: 0,
      devices: "mobile 8",
      link: "https://sleet.example/app",
    });
    assert.match(letter.subject, /12 scans/);
    assert.match(letter.text, /Performance:/);
    assert.match(letter.text, /Trend: \+50%/);
    assert.match(letter.text, /Location: Lagos, Nigeria/);
    assert.match(letter.text, /Engagement: 0 reviews, 2 signups, 0 carts/);
    assert.match(letter.text, /Not a list of visits/);
  });
});
