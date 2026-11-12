import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { cronRequestAllowed } from "./cron.ts";

describe("webhook cron auth", () => {
  it("accepts the bearer secret and a Vercel cron header only on Vercel", () => {
    assert.equal(
      cronRequestAllowed({ authorization: "Bearer night-shift", vercelCron: null, onVercel: false, secret: "night-shift" }),
      true,
    );
    assert.equal(
      cronRequestAllowed({ authorization: "Bearer wrong", vercelCron: "1", onVercel: false, secret: "night-shift" }),
      false,
    );
    assert.equal(
      cronRequestAllowed({ authorization: null, vercelCron: "1", onVercel: true, secret: undefined }),
      true,
    );
    assert.equal(
      cronRequestAllowed({ authorization: null, vercelCron: "1", onVercel: false, secret: undefined }),
      false,
    );
  });
});
