import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createServer } from "vite";

process.env.SLEET_DISABLE_WORKER = "1";

describe("sleet database", () => {
  it("pages codes, counts only successful scans, and retries webhook jobs", { timeout: 120_000 }, async () => {
    const server = await createServer({
      server: { middlewareMode: true, hmr: false },
      appType: "custom",
      logLevel: "error",
    });
    try {
      const data = await server.ssrLoadModule("/src/lib/sleet/data.server.ts");
      const model = await server.ssrLoadModule("/src/lib/sleet/model.ts");
      const user = "user_db_test";
      const other = "user_db_other";

      const input = (slug) => ({
        name: slug,
        kind: "link",
        tracked: true,
        slug,
        touchpointId: null,
        payload: { ...model.emptyPayload(), url: `https://brand.example/${slug}` },
        design: model.defaultDesign(),
        iosUrl: "",
        androidUrl: "",
        desktopUrl: "",
        utmSource: "",
        utmMedium: "",
        utmCampaign: "",
        expiresAt: null,
        activeFrom: null,
        scanLimit: 2,
        expiredMessage: "",
        tags: "ledger",
        passwordAction: "keep",
        password: "",
        gtin: "",
        gs1Lot: "",
        gs1Serial: "",
        routes: [],
        fenceLat: null,
        fenceLng: null,
        fenceRadiusM: null,
      });

      const first = await data.createCodeForUser(user, input("ledger-a"));
      const second = await data.createCodeForUser(user, input("ledger-b"));
      assert.equal("code" in first, true);
      assert.equal("code" in second, true);
      const hidden = await data.listCodes(other, { limit: 10 });
      assert.equal(hidden.codes.length, 0);

      const page = await data.listCodes(user, { limit: 1, q: "ledger" });
      assert.equal(page.codes.length, 1);
      assert.ok(page.nextCursor);
      const rest = await data.listCodes(user, { limit: 1, cursor: page.nextCursor, q: "ledger" });
      assert.equal(rest.codes.length, 1);
      assert.notEqual(rest.codes[0].id, page.codes[0].id);
      assert.equal(rest.nextCursor, null);

      const code = first.code;
      const scan = (fingerprint, outcome) =>
        data.recordScan({
          codeId: code.id,
          userId: user,
          fingerprint,
          device: "mobile",
          os: "iOS",
          browser: "Safari",
          referrer: "",
          locale: "en",
          outcome,
        });
      await scan("fp-deny", "denied");
      await scan("fp-ok-1", "redirect");
      let row = await data.getCode(user, code.id);
      assert.equal(row.scanCount, 2);
      assert.equal(row.effective, "active");
      assert.equal(await data.recentDeniedCount(code.id, "fp-deny"), 1);
      await scan("fp-ok-2", "redirect");
      row = await data.getCode(user, code.id);
      assert.equal(row.effective, "expired");

      await data.enqueueWebhookJob(user, "scan.recorded", { id: "evt_test", data: { ok: true } });
      const claimed = await data.claimWebhookJobs(4);
      const mine = claimed.filter((job) => job.userId === user);
      assert.equal(mine.length, 1);
      assert.equal(mine[0].attempts, 1);
      assert.equal((await data.claimWebhookJobs(4)).filter((job) => job.userId === user).length, 0);
      await data.rescheduleWebhookJob(mine[0].id, 0);
      const again = (await data.claimWebhookJobs(4)).filter((job) => job.userId === user);
      assert.equal(again.length, 1);
      assert.equal(again[0].attempts, 2);
      assert.equal(again[0].payload.data.ok, true);
      await data.finishWebhookJob(again[0].id);
      assert.equal((await data.claimWebhookJobs(4)).filter((job) => job.userId === user).length, 0);

      const pip = [{ lang: "", region: "", url: "https://brand.example/pip", linkType: "gs1:pip" }];
      const bare = await data.createCodeForUser(user, { ...input("gs1-bare"), kind: "gs1", gtin: "96385074", routes: pip });
      const lotted = await data.createCodeForUser(user, {
        ...input("gs1-lot"),
        kind: "gs1",
        gtin: "96385074",
        gs1Lot: "LOT1",
        routes: pip,
      });
      assert.equal(bare.code.gtin, "00000096385074");
      assert.equal((await data.getCodeByGs1("00000096385074", "LOT1", "")).slug, "gs1-lot");
      assert.equal((await data.getCodeByGs1("00000096385074", "", "")).slug, "gs1-bare");
      const shared = await data.createCodeForUser(other, { ...input("gs1-other"), kind: "gs1", gtin: "96385074", routes: pip });
      assert.equal(shared.code.gtin, "00000096385074");
      assert.equal(await data.getCodeByGs1("00000096385074", "", ""), null);
      assert.equal((await data.getCodeByGs1("00000096385074", "", "", other)).slug, "gs1-other");
      assert.equal((await data.getCodeByGs1("00000096385074", "LOT1", "", other)).slug, "gs1-other");
      assert.equal((await data.getCodeByGs1("00000096385074", "LOT1", "", user)).slug, "gs1-lot");
      const clash = await data.createCodeForUser(user, { ...input("gs1-clash"), kind: "gs1", gtin: "96385074", routes: pip });
      assert.equal(clash.error, "That GTIN, lot, and serial are already registered in this workspace.");
      assert.equal(lotted.code.gs1Lot, "LOT1");

      const floodInput = { ...input("flood-cap"), scanLimit: null };
      const flood = await data.createCodeForUser(user, floodInput);
      assert.equal("code" in flood, true);
      for (let i = 0; i < 120; i += 1) {
        const saved = await data.recordScan({
          codeId: flood.code.id,
          userId: user,
          fingerprint: `flood-${i}`,
          device: "mobile",
          os: "iOS",
          browser: "Safari",
          referrer: "",
          locale: "en",
          outcome: "redirect",
        });
        assert.equal(saved.recorded, true);
      }
      const blocked = await data.recordScan({
        codeId: flood.code.id,
        userId: user,
        fingerprint: "flood-over",
        device: "mobile",
        os: "iOS",
        browser: "Safari",
        referrer: "",
        locale: "en",
        outcome: "redirect",
      });
      assert.equal(blocked.recorded, false);
      assert.equal(blocked.scanId, null);
      assert.equal((await data.getCode(user, flood.code.id)).scanCount, 120);

      const refused = await data.createWebhook(user, "https://127.0.0.1/sleet", ["scan.recorded"]);
      assert.match(refused.error, /public/);
      const converted = await data.createWebhook(user, "https://example.com/sleet", ["scan.converted"]);
      assert.equal(converted.error, undefined);
      assert.deepEqual(converted.webhook.events, ["scan.converted"]);

      const routed = await data.recordScan({
        codeId: code.id,
        userId: user,
        fingerprint: "fp-route",
        device: "mobile",
        os: "iOS",
        browser: "Safari",
        referrer: "",
        locale: "fr-FR",
        outcome: "redirect",
        country: "fr",
        routeKey: "ios",
      });
      assert.equal(routed.recorded, true);
      await data.recordScan({
        codeId: code.id,
        userId: user,
        fingerprint: "fp-city",
        device: "desktop",
        os: "macOS",
        browser: "Chrome",
        referrer: "https://secret.example/person",
        locale: "en",
        outcome: "redirect",
        country: "Berlin",
        routeKey: "not a route",
      });
      const scans = await data.listScans(user, code.id, { limit: 10 });
      const ios = scans.scans.find((row) => row.routeKey === "ios");
      const city = scans.scans.find((row) => row.os === "macOS");
      assert.equal(ios.country, "FR");
      assert.equal(city.country, "");
      assert.equal(city.routeKey, "");
      const window = (await server.ssrLoadModule("/src/lib/sleet/window.ts")).daysWindow(30);
      const stats = await data.codeStats(user, code.id, window);
      assert.equal(stats.rules.some((row) => row.key === "ios" && row.scans >= 1), true);
      const csv = await data.exportScans(user, window, code.id);
      assert.match(csv.csv, /^time,symbol,device,os,browser,language,outcome,closed,country/);
      assert.equal(csv.csv.includes("fp-"), false);
      assert.equal(csv.csv.includes("Berlin"), false);
      assert.equal(csv.csv.includes("secret.example"), false);
      assert.match(csv.csv, /,FR/);
      const opened = await data.openShare(user, "code", code.id);
      assert.match(opened.token, /^[abcdefghjkmnpqrstuvwxyz23456789]{24}$/);
      const report = await data.publicReport(opened.token);
      assert.equal(report.name, code.name);
      assert.equal(JSON.stringify(report).includes("brand.example"), false);
      assert.equal((await data.openShare(other, "code", code.id)).error, "Symbol not found.");
      await data.revokeShare(user, "code", code.id);
      assert.equal(await data.publicReport(opened.token), null);

      const closed = await data.closeLatest(user, code.id, "signup");
      assert.equal(closed.created, true);
      assert.equal(closed.kind, "signup");
      const kept = await data.closeLatest(user, code.id, "review");
      assert.equal(kept.created, false);
      assert.equal(kept.kind, "signup");
      assert.match((await data.closeLatest(user, "missing", "review")).error, /No scan/);

      const campaign = await data.createCampaign(user, {
        name: "Spring",
        status: "active",
        startsAt: null,
        expiresAt: "2020-01-01T00:00:00Z",
        pausedMessage: "",
        scheduledMessage: "",
        expiredMessage: "The season ended.",
        fenceLat: null,
        fenceLng: null,
        fenceRadiusM: null,
      });
      assert.equal(campaign.error, undefined);
      const member = await data.createCodeForUser(user, { ...input("campaign-member"), scanLimit: null });
      assert.equal("code" in member, true);
      const joined = await data.updateCodeForUser(user, member.code.id, { ...input("campaign-member"), scanLimit: null, slug: member.code.slug, campaignId: campaign.campaign.id });
      assert.equal(joined.code.effective, "expired");
      assert.equal(joined.code.blockedByCampaign, true);
      assert.equal(joined.code.campaignMessage, "The season ended.");
      const paused = await data.updateCampaign(user, campaign.campaign.id, {
        name: "Spring",
        status: "paused",
        startsAt: null,
        expiresAt: null,
        pausedMessage: "This flight is grounded.",
        scheduledMessage: "",
        expiredMessage: "",
        fenceLat: 6.45,
        fenceLng: 3.4,
        fenceRadiusM: 200,
      });
      assert.equal(paused.campaign.status, "paused");
      const held = await data.getCode(user, member.code.id);
      assert.equal(held.effective, "paused");
      assert.equal(held.campaignMessage, "This flight is grounded.");
      assert.equal(held.fenceRadiusM, null);
      assert.equal(held.campaignFenceRadiusM, 200);
      await data.recordScan({
        codeId: member.code.id,
        userId: user,
        fingerprint: "fp-campaign",
        device: "mobile",
        os: "Android",
        browser: "Chrome",
        referrer: "",
        locale: "en-NG",
        outcome: "redirect",
        country: "NG",
        routeKey: "default",
      });
      const campaignReport = await data.campaignStats(user, campaign.campaign.id, window);
      assert.equal(campaignReport.totals.scans >= 1, true);
      assert.equal(campaignReport.series.length, window.days);
      assert.equal(campaignReport.members.some((row) => row.id === member.code.id && row.scans >= 1), true);
      assert.equal(campaignReport.countries.some((row) => row.code === "NG"), true);
      const symbol = await data.codeStats(user, member.code.id, window);
      assert.equal(symbol.totals.scans, campaignReport.members.find((row) => row.id === member.code.id).scans);
      const stillFull = await data.deleteCampaign(user, campaign.campaign.id);
      assert.match(stillFull.error, /symbols/);
      await data.updateCodeForUser(user, member.code.id, { ...input("campaign-member"), scanLimit: null, slug: member.code.slug, campaignId: null });
      assert.equal((await data.deleteCampaign(user, campaign.campaign.id)).deleted, true);
    } finally {
      await server.close();
    }
  });
});
