import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { roleChange } from "./platform.ts";

describe("platform roles", () => {
  it("lets an owner change roles and keeps the last owner", () => {
    assert.equal(roleChange("owner", "member", "admin", 1), null);
    assert.equal(roleChange("admin", "member", "admin", 1), null);
    assert.match(roleChange("admin", "owner", "admin", 2) ?? "", /owner/);
    assert.match(roleChange("owner", "owner", "admin", 1) ?? "", /at least one/);
    assert.equal(roleChange("owner", "owner", "admin", 2), null);
    assert.match(roleChange("member", "member", "admin", 1) ?? "", /admin/);
  });
});
