import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hostOk, isHomepage, normalizeHost, txtMatches } from "./domain.ts";
import { createHmac } from "node:crypto";
import { attachScanToken, scanTokenOk, signScanToken } from "./scan-token.ts";
import { signingSecret } from "./runtime.ts";

describe("print host", () => {
  it("accepts a public hostname and refuses a local one", () => {
    assert.equal(hostOk("go.brand.com"), true);
    assert.equal(hostOk("https://Go.Brand.com/path"), true);
    assert.equal(normalizeHost("https://Go.Brand.com/path"), "go.brand.com");
    assert.equal(hostOk("localhost"), false);
    assert.equal(hostOk("127.0.0.1"), false);
    assert.equal(hostOk("printer.local"), false);
    assert.equal(hostOk("not a host"), false);
  });

  it("matches the TXT record exactly", () => {
    assert.equal(txtMatches(["v=spf1", "sleet=abc"], "sleet=abc"), true);
    assert.equal(txtMatches(["sleet=abc "], "sleet=abc"), true);
    assert.equal(txtMatches(["sleet=nope"], "sleet=abc"), false);
  });
});

describe("homepage destinations", () => {
  it("flags a bare origin and ignores a deep page", () => {
    assert.equal(isHomepage("https://brand.example/"), true);
    assert.equal(isHomepage("https://brand.example"), true);
    assert.equal(isHomepage("https://brand.example/spring"), false);
    assert.equal(isHomepage("not a url"), false);
  });
});

describe("scan close token", () => {
  it("round-trips and rejects a swapped signature", () => {
    const token = signScanToken("scan_abc");
    assert.equal(scanTokenOk("scan_abc", token), true);
    assert.equal(scanTokenOk("scan_other", token), false);
    const url = new URL(attachScanToken("https://brand.example/spring?utm_source=print", "scan_abc"));
    const [id, sig] = (url.searchParams.get("sleet_scan") ?? "").split(".");
    assert.equal(id, "scan_abc");
    assert.equal(scanTokenOk(id, sig), true);
    assert.equal(url.searchParams.get("utm_source"), "print");
    const forged = createHmac("sha256", "sleet-scan-token-v1").update("sleet-scan:v1:scan_abc").digest("base64url").slice(0, 32);
    assert.equal(scanTokenOk("scan_abc", forged), false);
    assert.notEqual(signingSecret(), "sleet-scan-token-v1");
  });
});
