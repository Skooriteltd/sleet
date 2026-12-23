import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canonicalLinkType, gs1Path, linksetDocument, linkTypeVoc, normalizeGtin, parseGs1Path, qualifierOk } from "./gs1.ts";
import { pickMarket, regionFromAcceptLanguage } from "./market.ts";
import { emptyPayload, validateInput, type CodeInput } from "./model.ts";
import { defaultDesign } from "./model.ts";
import { httpRedirect, chooseRoute } from "./rules.ts";

const rules = [
  { lang: "fr", region: "FR", url: "https://brand.example/both", linkType: "" },
  { lang: "", region: "FR", url: "https://brand.example/region", linkType: "" },
  { lang: "fr", region: "", url: "https://brand.example/lang", linkType: "" },
  { lang: "", region: "", url: "https://brand.example/default", linkType: "" },
];

describe("gtin", () => {
  it("pads a GTIN-8 and rejects a bad check digit", () => {
    assert.equal(normalizeGtin("96385074"), "00000096385074");
    assert.equal(normalizeGtin("9638 5074"), "00000096385074");
    assert.equal(normalizeGtin("96385075"), "");
    assert.equal(normalizeGtin("123"), "");
    assert.equal(gs1Path("00000096385074", "LOT-1", "SN_9"), "/01/00000096385074/10/LOT-1/21/SN_9");
  });
});

describe("digital link path", () => {
  it("reads GTIN, lot, and serial and ignores anything else", () => {
    assert.deepEqual(parseGs1Path("/01/96385074"), { gtin: "00000096385074", lot: "", serial: "" });
    assert.deepEqual(parseGs1Path("/01/00000096385074/10/LOT-1/21/SN_9"), {
      gtin: "00000096385074",
      lot: "LOT-1",
      serial: "SN_9",
    });
    assert.equal(parseGs1Path("/01/96385075"), null);
    assert.equal(parseGs1Path("/01/00000096385074/99/nope"), null);
    assert.equal(parseGs1Path("/r/spring"), null);
    assert.equal(canonicalLinkType("https://gs1.org/voc/pip"), "gs1:pip");
    assert.equal(linkTypeVoc("gs1:dpp"), "https://gs1.org/voc/dpp");
    assert.equal(qualifierOk("LOT.1"), true);
    assert.equal(qualifierOk("A+B"), true);
    assert.equal(qualifierOk("a/b"), false);
    assert.equal(qualifierOk("has space"), false);
    assert.equal(qualifierOk("x".repeat(21)), false);
    assert.deepEqual(parseGs1Path("/01/00000096385074/10/LOT.1"), {
      gtin: "00000096385074",
      lot: "LOT.1",
      serial: "",
    });
    const doc = linksetDocument("https://go.brand.com/01/00000096385074?linkType=gs1:pip", [
      { linkType: "gs1:pip", url: "https://brand.example/pip", lang: "", region: "" },
      { linkType: "gs1:instructions", url: "https://brand.example/help", lang: "en", region: "GB" },
    ]);
    assert.equal(doc.linkset[0]?.anchor, "https://go.brand.com/01/00000096385074");
    const pip = doc.linkset[0]?.["https://gs1.org/voc/pip"] as { href: string; hreflang?: string[] }[];
    const help = doc.linkset[0]?.["https://gs1.org/voc/instructions"] as { href: string; hreflang?: string[] }[];
    assert.deepEqual(pip, [{ href: "https://brand.example/pip" }]);
    assert.deepEqual(help, [{ href: "https://brand.example/help", hreflang: ["en-GB"] }]);
  });
});

describe("markets", () => {
  it("prefers country and language together, then country, then language", () => {
    assert.equal(pickMarket(rules, { lang: "fr", region: "FR" }), "https://brand.example/both");
    assert.equal(pickMarket(rules, { lang: "de", region: "FR" }), "https://brand.example/region");
    assert.equal(pickMarket(rules, { lang: "fr", region: "DE" }), "https://brand.example/lang");
    assert.equal(pickMarket(rules, { lang: "de", region: "DE" }), "https://brand.example/default");
    assert.equal(regionFromAcceptLanguage("en-GB,en;q=0.8"), "GB");
    assert.equal(regionFromAcceptLanguage("zh-Hans-CN"), "CN");
    assert.equal(regionFromAcceptLanguage("fr"), "");
  });

  it("lets a device URL beat a market, and ignores devices on a GS1 link", () => {
    const utm = { source: "", medium: "", campaign: "" };
    const link = {
      kind: "link" as const,
      iosUrl: "https://brand.example/ios",
      androidUrl: "",
      desktopUrl: "",
      payload: { ...emptyPayload(), url: "https://brand.example/fallback" },
      routes: rules,
    };
    assert.equal(httpRedirect(link, { os: "iOS", device: "mobile" }, utm, { lang: "fr", region: "FR" }), "https://brand.example/ios");
    assert.equal(chooseRoute(link, { os: "iOS", device: "mobile" }, utm, { lang: "fr", region: "FR" }).key, "ios");
    assert.equal(httpRedirect(link, { os: "Android", device: "mobile" }, utm, { lang: "fr", region: "FR" }), "https://brand.example/both");
    assert.equal(chooseRoute(link, { os: "Android", device: "mobile" }, utm, { lang: "fr", region: "FR" }).key, "m||fr|FR");
    const gs1 = {
      kind: "gs1" as const,
      iosUrl: "https://brand.example/ios",
      androidUrl: "",
      desktopUrl: "",
      payload: { ...emptyPayload(), url: "" },
      routes: [
        { lang: "", region: "FR", url: "https://brand.example/fr", linkType: "gs1:pip" },
        { lang: "", region: "", url: "https://brand.example/pip", linkType: "gs1:pip" },
        { lang: "", region: "", url: "https://brand.example/help", linkType: "gs1:instructions" },
      ],
    };
    assert.equal(
      httpRedirect(gs1, { os: "iOS", device: "mobile" }, utm, { lang: "fr", region: "FR", linkType: "gs1:pip" }),
      "https://brand.example/fr",
    );
    assert.equal(chooseRoute(gs1, { os: "iOS", device: "mobile" }, utm, { lang: "fr", region: "FR", linkType: "gs1:pip" }).key, "m|gs1:pip||FR");
    assert.equal(httpRedirect(gs1, { os: "iOS", device: "mobile" }, utm, { lang: "", region: "", linkType: "gs1:dpp" }), null);
    assert.equal(chooseRoute(gs1, { os: "iOS", device: "mobile" }, utm, { lang: "", region: "", linkType: "gs1:dpp" }).key, "");
  });
});

describe("gs1 input", () => {
  it("requires a product page and a real GTIN", () => {
    const base: CodeInput = {
      name: "Carton",
      kind: "gs1",
      tracked: true,
      slug: "",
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
      gtin: "96385074",
      gs1Lot: "",
      gs1Serial: "",
      routes: [{ lang: "", region: "", url: "https://brand.example/pip", linkType: "gs1:pip" }],
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
    };
    assert.equal(validateInput(base, "create"), null);
    assert.equal(validateInput({ ...base, gtin: "96385075" }, "create"), "Enter a GTIN with a valid check digit.");
    assert.equal(
      validateInput({ ...base, routes: [{ lang: "", region: "", url: "https://brand.example/help", linkType: "gs1:instructions" }] }, "create"),
      "Add a product page for this GTIN.",
    );
  });
});
