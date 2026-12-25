import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { engagedCount, engagementRate, trendLine, yieldText } from "./reading.ts";

describe("reading", () => {
  it("counts only a review, a signup, or a cart", () => {
    assert.equal(engagedCount([{ kind: "signup", count: 2 }, { kind: "redirect", count: 8 }]), 2);
    assert.equal(engagementRate(10, 2), "20%");
    assert.equal(engagementRate(0, 0), "No scans");
    assert.equal(engagementRate(4, 0), "None closed");
  });

  it("does not divide by zero", () => {
    assert.equal(yieldText(4, 0), null);
    assert.equal(yieldText(4, 1000), "0.4%");
    assert.equal(trendLine(12, 8, "previous seven days"), "+50% versus the previous seven days.");
    assert.equal(trendLine(3, 0, "previous day"), "The previous day had none.");
  });
});
