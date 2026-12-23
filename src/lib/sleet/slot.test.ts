import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { claimSuccessSlot } from "./slot.ts";

describe("scan cap", () => {
  it("lets exactly one of two overlapping successes take the last slot", async () => {
    const db = new PGlite();
    await db.waitReady;
    await db.exec(`
      create table qr_codes (
        id text primary key,
        user_id text not null,
        success_count integer not null default 0,
        scan_limit integer,
        updated_at timestamptz not null default now()
      )
    `);
    await db.query(`insert into qr_codes (id, user_id, scan_limit) values ('c', 'u', 1)`);
    const query = async (text: string, params: unknown[]) => {
      const result = await db.query<Record<string, unknown>>(text, params);
      return result.rows;
    };
    const [first, second] = await Promise.all([
      claimSuccessSlot(query, "c", "u"),
      claimSuccessSlot(query, "c", "u"),
    ]);
    assert.equal(first !== second, true);
    const left = await db.query<{ success_count: number }>(`select success_count from qr_codes where id = 'c'`);
    assert.equal(Number(left.rows[0]?.success_count), 1);
    await db.query(`update qr_codes set success_count = 0, scan_limit = null where id = 'c'`);
    assert.equal(await claimSuccessSlot(query, "c", "u"), true);
    assert.equal(await claimSuccessSlot(query, "c", "u"), true);
    await db.close();
  });
});
