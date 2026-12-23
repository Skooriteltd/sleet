import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cronRequestAllowed } from "./cron.ts";

describe("webhook cron auth", () => {
  it("accepts only the bearer secret", () => {
    assert.equal(cronRequestAllowed({ authorization: "Bearer night-shift", secret: "night-shift" }), true);
    assert.equal(cronRequestAllowed({ authorization: "Bearer wrong", secret: "night-shift" }), false);
    assert.equal(cronRequestAllowed({ authorization: "Bearer night-shift", secret: undefined }), false);
    assert.equal(cronRequestAllowed({ authorization: null, secret: "night-shift" }), false);
    assert.equal(cronRequestAllowed({ authorization: "Bearer ", secret: "" }), false);
  });
});
