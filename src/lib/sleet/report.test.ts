import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { countryCode, countryName, mergeRules, routeLabel, scanCsv } from "./report.ts";
import { chooseRoute, configuredRouteKeys } from "./rules.ts";
import { emptyPayload } from "./model.ts";
import { daysWindow, previousWindow, reportWindow, windowBounds } from "./window.ts";

const now = new Date("2026-03-15T15:00:00.000Z");

describe("report window", () => {
  it("counts inclusive utc days and clamps a custom range", () => {
    const week = daysWindow(7, now);
    assert.deepEqual(week, { preset: "7", from: "2026-03-09", to: "2026-03-15", days: 7 });
    assert.equal(windowBounds(week).end, "2026-03-16T00:00:00.000Z");
    const swapped = reportWindow({ preset: "custom", from: "2026-03-15", to: "2026-03-10" }, now);
    assert.equal(swapped.from, "2026-03-10");
    assert.equal(swapped.to, "2026-03-15");
    const huge = reportWindow({ preset: "custom", from: "2020-01-01", to: "2026-03-15" }, now);
    assert.equal(huge.days, 366);
    assert.equal(reportWindow({ preset: "custom", from: "nope", to: "2026-03-15" }, now).preset, "30");
    assert.equal(previousWindow(week).to, "2026-03-08");
    assert.equal(previousWindow(week).days, 7);
  });
});

describe("rule identity", () => {
  it("names the page that opened and never stores the address in the key", () => {
    const code = {
      kind: "link" as const,
      iosUrl: "https://brand.example/ios",
      androidUrl: "",
      desktopUrl: "",
      payload: { ...emptyPayload(), url: "https://brand.example/fallback" },
      routes: [{ lang: "", region: "", url: "https://brand.example/market", linkType: "" }],
    };
    const utm = { source: "", medium: "", campaign: "" };
    const landed = chooseRoute(code, { os: "macOS", device: "desktop" }, utm, { lang: "en", region: "DE" });
    assert.equal(landed.dest, "https://brand.example/market");
    assert.equal(landed.key, "m|||");
    assert.equal(landed.key.includes("brand.example"), false);
    assert.deepEqual(configuredRouteKeys(code), ["ios", "default", "m|||"]);
    assert.equal(routeLabel("m|gs1:pip|fr|FR"), "Product page · fr-FR");
    assert.equal(routeLabel("ios"), "iPhone");
  });

  it("shares scans across the rules in force, including ones that have not been opened", () => {
    const rows = mergeRules(["ios", "default"], [
      { key: "ios", scans: 3, unique: 2 },
      { key: "", scans: 1, unique: 1 },
    ]);
    assert.equal(rows[0].label, "iPhone");
    assert.equal(rows[1].label, "Default");
    assert.equal(rows[1].scans, 0);
    assert.equal(rows[2].label, "Not recorded");
    assert.equal(rows.reduce((sum, row) => sum + row.share, 0), 1);
  });
});

describe("country and csv", () => {
  it("keeps a country code and drops a city", () => {
    assert.equal(countryCode("fr"), "FR");
    assert.equal(countryCode("Berlin"), "");
    assert.equal(countryCode("XX"), "");
    assert.equal(countryName("DE"), "Germany");
    assert.equal(countryName("FR"), "France");
  });

  it("exports the agreed columns and nothing that identifies a person", () => {
    const csv = scanCsv([
      {
        story: "Fri, 15 Mar, 12:00 GMT. Lyon, France. First visit, mobile, iOS, Safari, opened the destination.",
        time: "2026-03-15T12:00:00.000Z",
        symbol: "Harbor, spring",
        device: "mobile",
        os: "iOS",
        browser: "Safari",
        language: "fr-FR",
        outcome: "redirect",
        closed: "add_to_cart",
        unique: "yes",
        city: "Lyon",
        region: "ARA",
        country: "FR",
      },
      {
        story: "A return visit.",
        time: "2026-03-15T12:01:00.000Z",
        symbol: "=cmd|a,b",
        device: "desktop",
        os: "macOS",
        browser: "Chrome",
        language: "en",
        outcome: "redirect",
        closed: "",
        unique: "no",
        city: "",
        region: "",
        country: "DE",
      },
    ]);
    assert.equal(csv.split("\n")[0], "story,time,symbol,device,os,browser,language,outcome,closed,unique,city,region,country");
    assert.match(csv, /Lyon, France/);
    assert.match(csv, /"Harbor, spring"/);
    assert.match(csv, /"'=cmd\|a,b"/);
    assert.equal(csv.includes("fingerprint"), false);
    assert.equal(csv.includes("http"), false);
  });
});
