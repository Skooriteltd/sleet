import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBlockedAddress, webhookUrlIssue } from "./guard.ts";

describe("isBlockedAddress", () => {
  it("blocks private, loopback, and link-local addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1"]) {
      assert.equal(isBlockedAddress(ip), true, ip);
    }
  });

  it("allows public addresses", () => {
    for (const ip of ["8.8.8.8", "1.1.1.1", "2001:4860:4860::8888"]) {
      assert.equal(isBlockedAddress(ip), false, ip);
    }
  });
});

describe("webhookUrlIssue", () => {
  it("accepts a public https origin", () => {
    assert.equal(webhookUrlIssue("https://hooks.example.com/sleet"), null);
  });

  it("rejects private targets and odd shapes", () => {
    assert.equal(webhookUrlIssue("http://hooks.example.com/sleet")?.includes("https"), true);
    assert.equal(webhookUrlIssue("https://user:pass@hooks.example.com/sleet")?.includes("credentials"), true);
    assert.equal(webhookUrlIssue("https://hooks.example.com:8443/sleet")?.includes("443"), true);
    assert.equal(webhookUrlIssue("https://localhost/hook"), "Webhook host is not public.");
    assert.equal(webhookUrlIssue("https://169.254.169.254/latest"), "Webhook host is not a public address.");
    assert.equal(webhookUrlIssue("https://metadata.google.internal/"), "Webhook host is not public.");
  });
});
