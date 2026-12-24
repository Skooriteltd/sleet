import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { trustedClientIp, trustedRequestHost } from "./client-ip.ts";
import { colorsContrast, defaultDesign, isHttpUrl, sanitizeDesign, unbiasedIndex, validateInput, emptyPayload, type CodeInput } from "./model.ts";
import { webhookSignature } from "./sign.ts";
import { emailAndPasswordConfig } from "../auth/email-password.ts";
import { publicIndex } from "./index-doc.ts";
import { accountLetter, authActionUrl } from "./mail.ts";
import { openSecret, sealSecret } from "./seal.ts";
import { addressReady, idempotencyDecision, idempotencyKeyIssue, isProductionRuntime, ledgerLine, mailReady, overStudioLimit, productionChecks, referrerPath, retentionDays, signupBucket, signupEmailFromBody, signupGate, signupOpen, STUDIO_LIMITS } from "./runtime.ts";

const base: CodeInput = {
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
};

describe("print contrast", () => {
  it("rejects gray on white and light modules, and keeps a stored pair", () => {
    assert.equal(defaultDesign().margin, 4);
    assert.equal(colorsContrast("#121714", "#f3f4ef"), true);
    assert.equal(colorsContrast("#555555", "#ffffff"), true);
    assert.equal(colorsContrast("#aaaaaa", "#ffffff"), false);
    assert.equal(colorsContrast("#ffffff", "#121714"), false);
    assert.match(validateInput({ ...base, design: { ...defaultDesign(), fg: "#aaaaaa", bg: "#ffffff" } }, "create") ?? "", /too close/);
    const kept = sanitizeDesign({ fg: "#aaaaaa", bg: "#ffffff", margin: 2 });
    assert.equal(kept.fg, "#aaaaaa");
    assert.equal(kept.bg, "#ffffff");
    assert.equal(kept.margin, 2);
  });
});

describe("client address", () => {
  it("ignores forwarded-for and untrusted real-ip", () => {
    const headers = { get: (name: string) => (name === "x-forwarded-for" ? "1.1.1.1" : name === "x-real-ip" ? "8.8.8.8" : null) };
    assert.equal(trustedClientIp(headers, { vercel: false, trustProxy: false }), "");
    assert.equal(trustedClientIp(headers, { vercel: true, trustProxy: false }), "8.8.8.8");
    assert.equal(trustedClientIp({ get: () => "1.1.1.1, 2.2.2.2" }, { vercel: true, trustProxy: false }), "");
  });

  it("ignores a forwarded host unless the platform set it", () => {
    const headers = { get: (name: string) => (name === "x-forwarded-host" ? "Brand.Example:443, spoof.test" : null) };
    assert.equal(trustedRequestHost("sleet.test:8080", headers, { vercel: false, trustProxy: false }), "sleet.test");
    assert.equal(trustedRequestHost("sleet.test", headers, { vercel: true, trustProxy: false }), "brand.example");
    assert.equal(trustedRequestHost("sleet.test.", { get: () => null }, { vercel: true, trustProxy: false }), "sleet.test");
  });
});

describe("runtime policy", () => {
  it("fails closed on signup, retention, and referrers", () => {
    assert.equal(isProductionRuntime({ VERCEL_ENV: "production" }), true);
    assert.equal(isProductionRuntime({ NODE_ENV: "production" }), true);
    assert.equal(isProductionRuntime({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" }), false);
    assert.equal(signupOpen({}), true);
    assert.equal(signupOpen({ SLEET_OPEN_SIGNUP: "1" }), true);
    assert.equal(signupOpen({ SLEET_OPEN_SIGNUP: "0" }), false);
    assert.equal(overStudioLimit(STUDIO_LIMITS.symbols - 1, 1, STUDIO_LIMITS.symbols), false);
    assert.equal(overStudioLimit(STUDIO_LIMITS.symbols, 1, STUDIO_LIMITS.symbols), true);
    assert.equal(signupBucket("203.0.113.4", true)?.bucket, "signup:203.0.113.4");
    assert.equal(signupBucket(null, true)?.limit, 30);
    assert.equal(signupBucket(null, false), null);
    assert.equal(mailReady({}), false);
    assert.equal(mailReady({ RESEND_API_KEY: "re_test_key", SLEET_MAIL_FROM: "Sleet <studio@example.com>" }), true);
    assert.equal(emailAndPasswordConfig({}).autoSignIn, true);
    assert.equal(emailAndPasswordConfig({ RESEND_API_KEY: "re_test_key", SLEET_MAIL_FROM: "Sleet <studio@example.com>" }).autoSignIn, false);
    assert.equal(addressReady({ VERCEL: "1" }), true);
    assert.equal(addressReady({}), false);
    const reset = authActionUrl("https://sleet.example/reset-password/abc?callbackURL=%2Flogin");
    assert.equal(reset, "https://sleet.example/api/auth/reset-password/abc?callbackURL=%2Flogin");
    assert.match(accountLetter("verify", "https://sleet.example/api/auth/verify-email?token=t").text, /Confirm this address/);
    const sealed = sealSecret("whsec_test", "x".repeat(32));
    assert.equal(sealed.startsWith("v1."), true);
    assert.equal(sealed.includes("whsec_test"), false);
    assert.equal(openSecret(sealed, "x".repeat(32)), "whsec_test");
    assert.equal(openSecret("whsec_legacy", "x".repeat(32)), "whsec_legacy");
    assert.equal(retentionDays({}), 180);
    assert.equal(retentionDays({ SLEET_SCAN_RETENTION_DAYS: "90" }), 90);
    assert.equal(retentionDays({ SLEET_SCAN_RETENTION_DAYS: "10" }), 180);
    assert.equal(referrerPath("https://a.example/path?token=secret#x"), "https://a.example/path");
    assert.equal(referrerPath("not a url?token=secret").includes("?"), false);
    assert.match(ledgerLine(180), /180 days/);
    assert.equal(ledgerLine(180).toLowerCase().includes("ip"), false);
    assert.equal(signupEmailFromBody("application/json", '{"email":"A@Example.com"}'), "a@example.com");
    assert.equal(
      signupEmailFromBody("application/x-www-form-urlencoded", "name=A&email=A%40Example.com&password=long-enough"),
      "a@example.com",
    );
    assert.equal(signupEmailFromBody("application/json", "not-json"), null);
    assert.equal(signupGate({ open: false, email: "a@example.com", invited: true }), "allow");
    assert.equal(signupGate({ open: false, email: "a@example.com", invited: false }), "deny");
    assert.equal(signupGate({ open: false, email: null, invited: false }), "deny");
    assert.equal(signupGate({ open: true, email: null, invited: false }), "allow");
  });

  it("checks idempotency keys without storing them", () => {
    assert.equal(idempotencyKeyIssue(""), null);
    assert.equal(idempotencyKeyIssue("a".repeat(129))?.includes("128"), true);
    assert.equal(idempotencyKeyIssue("has space")?.includes("ASCII"), true);
    assert.equal(idempotencyDecision(null, "h"), "fresh");
    assert.equal(idempotencyDecision({ hash: "h" }, "h"), "replay");
    assert.equal(idempotencyDecision({ hash: "h" }, "other"), "conflict");
  });
});

describe("public index", () => {
  it("tells a stranger how to create a symbol and read scans", () => {
    const doc = publicIndex({});
    assert.equal(doc.auth.header.startsWith("Authorization: Bearer "), true);
    assert.match(doc.auth.obtain, /Developers/);
    assert.equal(doc.limits.requests_per_key_per_minute, 60);
    assert.equal(doc.limits.symbols, 200);
    assert.equal(doc.create.example.kind, "link");
    assert.equal(doc.create.kinds.gs1.includes("gs1:pip"), true);
    assert.equal(doc.scans.fields.includes("scanned_at"), true);
    assert.equal(doc.scans.fields.includes("fingerprint"), false);
    assert.match(doc.webhooks.delivery.signature, /HMAC-SHA256/);
    assert.equal(doc.errors.shape.error.code, "invalid");
    assert.equal(doc.endpoints.some((row) => row.path === "/api/v1/codes" && row.method === "POST"), true);
    assert.match(doc.curl, /POST \/api\/v1\/codes/);
    assert.match(publicIndex({}, "https://go.example").curl, /https:\/\/go\.example\/api\/v1\/codes/);
    assert.equal(JSON.stringify(doc).toLowerCase().includes("raw ip"), false);
  });
});

describe("redirect safety", () => {
  it("allows only http(s)", () => {
    assert.equal(isHttpUrl("javascript:alert(1)"), false);
    assert.equal(isHttpUrl("data:text/html,hi"), false);
    assert.equal(isHttpUrl("https://brand.example/a"), true);
  });
});

describe("unbiased alphabet", () => {
  it("skips bytes that would wrap the modulus", () => {
    assert.equal(unbiasedIndex(248, 62), null);
    assert.equal(unbiasedIndex(255, 62), null);
    assert.equal(unbiasedIndex(61, 62), 61);
    assert.equal(unbiasedIndex(0, 16), 0);
  });
});

describe("webhook signature", () => {
  it("matches the frozen timestamped vector", async () => {
    const body = JSON.stringify({ id: "evt_1", type: "scan.recorded", data: { ok: true } });
    const hex = await webhookSignature("whsec_test", "1700000000", body);
    assert.equal(hex, "1ae00d5341e41e001c724f61a7531cd0e152c038215c23d32255d2534d390a06");
  });
});

describe("signing secret", () => {
  it("throws in production when the secret is missing", async () => {
    const { signingSecret } = await import("./runtime.ts");
    assert.throws(() => signingSecret({ VERCEL_ENV: "production" }), /BETTER_AUTH_SECRET/);
    assert.equal(signingSecret({ NODE_ENV: "development" }).includes("sleet-scan-token"), false);
  });
});

describe("production checks", () => {
  it("blocks a production deploy that is still on the preview database", () => {
    const checks = productionChecks({ VERCEL_ENV: "production" }, "pglite");
    const byId = Object.fromEntries(checks.map((check) => [check.id, check.state]));
    assert.equal(byId.database, "blocked");
    assert.equal(byId.secret, "blocked");
    assert.equal(byId.cron, "blocked");
    assert.equal(byId.signup, "ready");
    assert.equal(JSON.stringify(checks).includes("BETTER_AUTH_SECRET"), false);
  });

  it("treats open signup as ready and a closed door as a restriction", () => {
    const dev = productionChecks({ NODE_ENV: "development" }, "pglite");
    assert.equal(dev.every((check) => check.state !== "blocked"), true);
    const open = productionChecks({
      VERCEL: "1",
      VERCEL_ENV: "production",
      BETTER_AUTH_SECRET: "x".repeat(32),
      CRON_SECRET: "y".repeat(16),
      RESEND_API_KEY: "re_test_key",
      SLEET_MAIL_FROM: "Sleet <studio@example.com>",
    }, "neon");
    assert.equal(open.find((check) => check.id === "signup")?.state, "ready");
    assert.equal(open.find((check) => check.id === "mail")?.state, "ready");
    assert.equal(open.find((check) => check.id === "address")?.state, "ready");
    const bare = productionChecks({ VERCEL_ENV: "production", BETTER_AUTH_SECRET: "x".repeat(32), CRON_SECRET: "y".repeat(16) }, "neon");
    assert.equal(bare.find((check) => check.id === "mail")?.state, "blocked");
    assert.equal(bare.find((check) => check.id === "address")?.state, "blocked");
    const closed = productionChecks({ VERCEL_ENV: "production", SLEET_OPEN_SIGNUP: "0", BETTER_AUTH_SECRET: "x".repeat(32), CRON_SECRET: "y".repeat(16) }, "neon");
    assert.equal(closed.find((check) => check.id === "signup")?.state, "dev");
    assert.equal(open.find((check) => check.id === "database")?.state, "ready");
  });
});
