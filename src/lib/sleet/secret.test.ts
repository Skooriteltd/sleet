import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkPassword, hashPassword, passwordNeedsUpgrade } from "./secret.ts";

async function legacyHash(password: string): Promise<string> {
  const salt = "0011223344556677";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
  const hash = [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${salt}:${hash}`;
}

describe("gate passwords", () => {
  it("round-trips a slow hash and rejects the wrong password", async () => {
    const stored = await hashPassword("correct horse");
    assert.equal(stored.startsWith("pbkdf2:"), true);
    assert.equal(passwordNeedsUpgrade(stored), false);
    assert.equal(await checkPassword("correct horse", stored), true);
    assert.equal(await checkPassword("wrong horse", stored), false);
  });

  it("still verifies a legacy fast hash so existing gates keep working", async () => {
    const stored = await legacyHash("printed-code");
    assert.equal(passwordNeedsUpgrade(stored), true);
    assert.equal(await checkPassword("printed-code", stored), true);
    assert.equal(await checkPassword("nope", stored), false);
  });
});
