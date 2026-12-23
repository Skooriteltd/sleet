import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { connectPinned, isBlockedAddress, pinAddress, webhookUrlIssue } from "./guard.ts";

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

describe("pinned dial", () => {
  it("refuses a private or mixed set and dials only the checked public address", async () => {
    assert.equal("error" in pinAddress([]), true);
    assert.equal("error" in pinAddress(["8.8.8.8", "169.254.169.254"]), true);
    let mixedDial = "";
    const mixed = await connectPinned(["8.8.8.8", "127.0.0.1"], async (ip: string) => {
      mixedDial = ip;
      return { status: 200, body: "" };
    });
    assert.equal("error" in mixed, true);
    assert.equal(mixedDial, "");
    let dialed = "";
    const ok = await connectPinned(["1.1.1.1"], async (ip: string) => {
      dialed = ip;
      return { status: 204, body: "ok" };
    });
    assert.deepEqual(ok, { status: 204, body: "ok" });
    assert.equal(dialed, "1.1.1.1");
  });
});
