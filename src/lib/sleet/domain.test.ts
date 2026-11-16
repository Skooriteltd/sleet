import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hostVerdict, openLine, txtLine } from "./domain.ts";
import { hostProof, hostProofOk } from "./scan-token.ts";

describe("host checks", () => {
  it("is verified only when the record matches and the name opens this studio", () => {
    assert.equal(hostVerdict("match", "open"), "verified");
    assert.equal(hostVerdict("match", "closed"), "pending");
    assert.equal(hostVerdict("match", ""), "pending");
    assert.equal(hostVerdict("missing", "open"), "pending");
    assert.equal(hostVerdict("mismatch", "open"), "pending");
    assert.match(txtLine("match"), /Matches/);
    assert.match(txtLine("missing"), /Not published/);
    assert.match(openLine("closed"), /does not open this studio/);
    assert.match(openLine(""), /Not checked/);
  });

  it("accepts only a proof from this studio", () => {
    const proof = hostProof("go.brand.com", "sleet=abc");
    assert.equal(hostProofOk("go.brand.com", "sleet=abc", proof), true);
    assert.equal(hostProofOk("go.brand.com", "sleet=other", proof), false);
    assert.equal(hostProofOk("other.brand.com", "sleet=abc", proof), false);
  });
});
