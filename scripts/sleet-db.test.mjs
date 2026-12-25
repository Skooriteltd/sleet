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
      const live = await data.listCodes(user, { q: "ledger", segment: "live" });
      assert.equal(live.codes.length, 1);
      assert.notEqual(live.codes[0].id, code.id);
      assert.equal(live.counts.live, 1);
      assert.equal(live.counts.watch, 1);
      assert.equal(live.counts.archived, 0);
      assert.equal(live.counts.all, 2);
      const watch = await data.listCodes(user, { q: "ledger", segment: "watch" });
      assert.equal(watch.codes.length, 1);
      assert.equal(watch.codes[0].id, code.id);

      await data.enqueueWebhookJob(user, "scan.recorded", { id: "evt_test", data: { ok: true } });
      const claimed = await data.claimWebhookJobs(4);
      const mine = claimed.filter((job) => job.userId === user);
      assert.equal(mine.length, 1);
      assert.equal(mine[0].attempts, 1);
      assert.equal((await data.claimWebhookJobs(4)).filter((job) => job.userId === user).length, 0);
      await data.finishWebhookJob(mine[0].id);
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

      const open = second.code;
      const routed = await data.recordScan({
        codeId: open.id,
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
      assert.equal(routed.capped, false);
      const overCap = await data.recordScan({
        codeId: code.id,
        userId: user,
        fingerprint: "fp-over-cap",
        device: "mobile",
        os: "iOS",
        browser: "Safari",
        referrer: "",
        locale: "en",
        outcome: "redirect",
      });
      assert.equal(overCap.recorded, false);
      assert.equal(overCap.capped, true);
      await data.recordScan({
        codeId: open.id,
        userId: user,
        fingerprint: "fp-city",
        device: "desktop",
        os: "macOS",
        browser: "Chrome",
        referrer: "https://secret.example/person?token=secret",
        locale: "en",
        outcome: "redirect",
        country: "Berlin",
        routeKey: "not a route",
      });
      const placeCode = await data.createCodeForUser(user, { ...input("ledger-place"), scanLimit: null });
      assert.equal("code" in placeCode, true);
      const placed = await data.recordScan({
        codeId: placeCode.code.id,
        userId: user,
        fingerprint: "fp-lagos",
        device: "mobile",
        os: "Android",
        browser: "Chrome",
        referrer: "",
        locale: "en-GB",
        outcome: "redirect",
        country: "NG",
        region: "LA",
        city: "Lagos",
      });
      assert.equal(placed.unique, true);
      const repeat = await data.recordScan({
        codeId: placeCode.code.id,
        userId: user,
        fingerprint: "fp-lagos",
        device: "mobile",
        os: "Android",
        browser: "Chrome",
        referrer: "",
        locale: "en",
        outcome: "view",
      });
      assert.equal(repeat.recorded, false);
      const db = await server.ssrLoadModule("/src/lib/db.ts");
      const placeSql = await db.getSql();
      await placeSql.query(`update scans set scanned_at = now() - interval '25 hours' where fingerprint = 'fp-lagos' and code_id = $1`, [placeCode.code.id]);
      const nextDay = await data.recordScan({
        codeId: placeCode.code.id,
        userId: user,
        fingerprint: "fp-lagos",
        device: "mobile",
        os: "Android",
        browser: "Chrome",
        referrer: "",
        locale: "en",
        outcome: "view",
      });
      assert.equal(nextDay.recorded, true);
      assert.equal(nextDay.unique, false);
      const scans = await data.listScans(user, open.id, { limit: 10 });
      const ios = scans.scans.find((row) => row.routeKey === "ios");
      const city = scans.scans.find((row) => row.os === "macOS");
      assert.equal(ios.country, "FR");
      assert.equal(city.country, "");
      assert.equal(city.city, "");
      assert.equal(city.routeKey, "");
      assert.equal(city.referrer, "https://secret.example/person");
      const placeRows = await data.listScans(user, placeCode.code.id, { limit: 10 });
      const lagos = placeRows.scans.find((row) => row.city === "Lagos");
      assert.equal(lagos.country, "NG");
      assert.equal(lagos.region, "LA");
      assert.equal(placeRows.scans.filter((row) => row.isUnique).length, 1);
      const window = (await server.ssrLoadModule("/src/lib/sleet/window.ts")).daysWindow(30);
      const stats = await data.codeStats(user, placeCode.code.id, window);
      assert.equal(stats.totals.unique, 1);
      assert.equal(stats.places.some((row) => row.city === "Lagos" && row.country === "NG"), true);
      const csv = await data.exportScans(user, window, placeCode.code.id);
      assert.match(csv.csv, /^story,time,symbol,device,os,browser,language,outcome,closed,unique,city,region,country/);
      assert.match(csv.csv, /Lagos, LA, Nigeria/);
      assert.match(csv.csv, /The network did not send a place/);
      assert.equal(csv.csv.includes("fp-"), false);
      assert.match(csv.csv, /Lagos/);
      assert.match(csv.csv, /,NG/);
      await placeSql.query(`delete from scans where fingerprint = 'fp-lagos' and code_id = $1`, [placeCode.code.id]);
      const afterRetention = await data.recordScan({
        codeId: placeCode.code.id,
        userId: user,
        fingerprint: "fp-lagos",
        device: "mobile",
        os: "Android",
        browser: "Chrome",
        referrer: "",
        locale: "en",
        outcome: "view",
      });
      assert.equal(afterRetention.unique, false);
      const openCsv = await data.exportScans(user, window, open.id);
      assert.equal(openCsv.csv.includes("secret.example"), false);
      assert.equal(openCsv.csv.includes("Berlin"), false);
      assert.match(openCsv.csv, /,FR/);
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

      assert.equal(await data.claimIdempotency(user, "POST", "/codes", "idem-1", "hash-a"), true);
      assert.equal(await data.claimIdempotency(user, "POST", "/codes", "idem-1", "hash-a"), false);
      assert.equal(await data.reclaimIdempotency(user, "POST", "/codes", "idem-1", "hash-a"), false);
      await data.finishIdempotency(user, "POST", "/codes", "idem-1", 201, "{\"ok\":true}");
      const stored = await data.readIdempotency(user, "POST", "/codes", "idem-1");
      assert.equal(stored.status, 201);
      assert.equal(stored.hash, "hash-a");
      assert.equal(stored.body, "{\"ok\":true}");
      await data.dropIdempotency(user, "POST", "/codes", "idem-1");
      assert.equal((await data.readIdempotency(user, "POST", "/codes", "idem-1")).status, 201);
      assert.equal(await data.claimIdempotency(user, "POST", "/codes", "idem-stale", "hash-b"), true);
      const sql = await (await server.ssrLoadModule("/src/lib/db.ts")).getSql();
      await sql.query(`update idempotency_keys set created_at = now() - interval '2 minutes' where idem_key = 'idem-stale'`);
      assert.equal(await data.reclaimIdempotency(user, "POST", "/codes", "idem-stale", "hash-other"), false);
      assert.equal(await data.reclaimIdempotency(user, "POST", "/codes", "idem-stale", "hash-b"), true);
      assert.equal(await data.reclaimIdempotency(user, "POST", "/codes", "idem-stale", "hash-b"), false);

      await data.enqueueWebhookJob(user, "scan.recorded", { id: "evt_keep", data: { ok: true } });
      const queued = await sql.query(`select id from webhook_jobs where user_id = $1 and payload->>'id' = 'evt_keep'`, [user]);
      assert.equal(queued.length, 1);
      await data.markWebhookProgress(queued[0].id, { id: "evt_keep", data: { ok: true }, _delivered: ["wh_1"] }, 60);
      const parked = await sql.query(`select payload, run_after > now() as waiting from webhook_jobs where id = $1`, [queued[0].id]);
      const payload = typeof parked[0].payload === "string" ? JSON.parse(parked[0].payload) : parked[0].payload;
      assert.deepEqual(payload._delivered, ["wh_1"]);
      assert.equal(Boolean(parked[0].waiting), true);

      const spring = await data.createCodeForUser(user, { ...input("tag-spring"), tags: "spring", scanLimit: null });
      const winter = await data.createCodeForUser(user, { ...input("tag-winter"), tags: "winter", scanLimit: null });
      assert.equal("code" in spring && "code" in winter, true);
      const springTag = (await data.listTags(user)).find((row) => row.tag === "spring");
      const tagged = await data.listCodes(user, { tag: "spring", segment: "all", limit: 40 });
      assert.equal(tagged.counts.all, springTag.count);
      assert.equal(tagged.codes.some((row) => row.slug === "tag-winter"), false);
      assert.equal(tagged.codes.every((row) => row.tags.toLowerCase().split(",").map((part) => part.trim()).includes("spring")), true);

      const switched = await data.createCodeForUser(user, {
        ...input("switch-me"),
        scanLimit: null,
        nextUrl: "https://brand.example/later",
        switchAt: "2099-01-01T00:00:00.000Z",
      });
      assert.equal(switched.code.slug, "switch-me");
      const secondSwitch = await data.updateCodeForUser(user, switched.code.id, {
        ...input("switch-me"),
        scanLimit: null,
        slug: "switch-me",
        nextUrl: "https://brand.example/other",
        switchAt: "2099-06-01T00:00:00.000Z",
      });
      assert.match(secondSwitch.error, /waiting/);
      await sql.query(`update qr_codes set switch_at = '2000-01-01T00:00:00Z' where id = $1`, [switched.code.id]);
      const due = await data.applyDueSwitch(await data.getCodeBySlug("switch-me"));
      assert.equal(due.slug, "switch-me");
      assert.equal(due.payload.url, "https://brand.example/later");
      assert.equal(due.nextUrl, "");

      const hourCode = await data.createCodeForUser(user, { ...input("hour-code"), scanLimit: null });
      const scanAt = (fingerprint) => data.recordScan({
        codeId: hourCode.code.id,
        userId: user,
        fingerprint,
        device: "mobile",
        os: "iOS",
        browser: "Safari",
        referrer: "",
        locale: "en",
        outcome: "redirect",
        country: "NG",
      });
      await scanAt("hour-a");
      await scanAt("hour-b");
      await sql.query(`update scans set scanned_at = '2026-06-01 00:30:00+00' where fingerprint = 'hour-a'`);
      await sql.query(`update scans set scanned_at = '2026-06-01 23:30:00+00' where fingerprint = 'hour-b'`);
      const hourDay = (await server.ssrLoadModule("/src/lib/sleet/window.ts")).reportWindow({ preset: "custom", from: "2026-06-01", to: "2026-06-01" });
      const hourStats = await data.codeStats(user, hourCode.code.id, hourDay);
      assert.equal(hourStats.hours[0].scans, 1);
      assert.equal(hourStats.hours[23].scans, 1);
      assert.equal(hourStats.hours[12].scans, 0);

      const makeTouch = (name, medium) => data.createTouchpoint(user, {
        name, medium, venue: "", city: "", status: "in_market", printQty: 10, notes: "", startsOn: "", endsOn: "",
      });
      const door = await makeTouch("Door poster", "poster");
      const glass = await makeTouch("Glass poster", "poster");
      const road = await makeTouch("Road board", "billboard");
      const medA = await data.createCodeForUser(user, { ...input("med-a"), scanLimit: null, touchpointId: door.touchpoint.id });
      const medB = await data.createCodeForUser(user, { ...input("med-b"), scanLimit: null, touchpointId: glass.touchpoint.id });
      const medC = await data.createCodeForUser(user, { ...input("med-c"), scanLimit: null, touchpointId: road.touchpoint.id });
      for (const [code, fingerprint] of [[medA, "med-1"], [medB, "med-2"], [medC, "med-3"]]) {
        await data.recordScan({
          codeId: code.code.id, userId: user, fingerprint, device: "mobile", os: "Android", browser: "Chrome", referrer: "", locale: "en", outcome: "redirect", country: "",
        });
      }
      const media = (await data.overview(user, window)).media;
      assert.ok(media.find((row) => row.medium === "poster").scans >= 2);
      assert.ok(media.find((row) => row.medium === "billboard").scans >= 1);

      const oldCamp = await data.createCampaign(user, {
        name: "Old run", status: "active", startsAt: null, expiresAt: null,
        pausedMessage: "", scheduledMessage: "", expiredMessage: "", fenceLat: null, fenceLng: null, fenceRadiusM: null,
      });
      const oldCode = await data.createCodeForUser(user, { ...input("old-run"), scanLimit: null, campaignId: oldCamp.campaign.id });
      await data.recordScan({
        codeId: oldCode.code.id, userId: user, fingerprint: "old-run-fp", device: "mobile", os: "iOS", browser: "Safari", referrer: "", locale: "en", outcome: "redirect", country: "",
      });
      await sql.query(`update scans set scanned_at = '2020-01-02 12:00:00+00' where fingerprint = 'old-run-fp'`);
      await sql.query(`update scan_days set day = '2020-01-02' where code_id = $1`, [oldCode.code.id]);
      const lifetime = (await data.listCampaigns(user)).find((row) => row.id === oldCamp.campaign.id);
      const recent = (await data.listCampaigns(user, window)).find((row) => row.id === oldCamp.campaign.id);
      assert.ok(lifetime.scans >= 1);
      assert.equal(recent.scans, 0);

      await sql.query(
        `insert into "user" (id, name, email, "emailVerified") values ($1,$2,$3,true), ($4,$5,$6,true) on conflict (id) do nothing`,
        ["user_owner_g", "Owner", "owner-g@example.com", "user_view_g", "Viewer", "view-g@example.com"],
      );
      const invited = await data.inviteGrant("user_owner_g", "view-g@example.com", "viewer", "owner-g@example.com");
      assert.equal((await data.studioAccess("user_view_g")).ownerId, "user_view_g");
      await data.setStudioFocus("user_view_g", "user_owner_g");
      const viewer = await data.studioAccess("user_view_g");
      assert.equal(viewer.role, "viewer");
      assert.equal(viewer.ownerId, "user_owner_g");
      const grantCode = await data.createCodeForUser("user_owner_g", { ...input("grant-symbol"), scanLimit: null });
      assert.equal(await data.getCode("user_view_g", grantCode.code.id), null);
      assert.ok(await data.getCode(viewer.ownerId, grantCode.code.id));
      const editorInvite = await data.inviteGrant("user_owner_g", "edit-g@example.com", "editor", "owner-g@example.com");
      await sql.query(
        `insert into "user" (id, name, email, "emailVerified") values ($1,$2,$3,true) on conflict (id) do nothing`,
        ["user_edit_g", "Editor", "edit-g@example.com"],
      );
      await data.setStudioFocus("user_edit_g", "user_owner_g");
      const editor = await data.studioAccess("user_edit_g");
      const edited = await data.updateCodeForUser(editor.ownerId, grantCode.code.id, { ...input("grant-symbol"), scanLimit: null, slug: grantCode.code.slug, name: "Edited by editor" });
      assert.equal(edited.code.name, "Edited by editor");
      assert.equal((await data.revokeGrant("user_owner_g", invited.grant.id)).revoked, true);
      assert.equal((await data.revokeGrant("user_owner_g", editorInvite.grant.id)).revoked, true);
      assert.equal((await data.studioAccess("user_view_g")).ownerId, "user_view_g");
      assert.equal(await data.getCode("user_view_g", grantCode.code.id), null);
      assert.ok(await data.getCode("user_owner_g", grantCode.code.id));

      const keptRead = await data.saveRead(user, "https://brand.example/harbor");
      assert.equal((await data.listReads(user)).some((row) => row.id === keptRead.read.id), true);
      assert.equal((await data.deleteRead(user, keptRead.read.id)).deleted, true);
      assert.equal((await data.listReads(user)).some((row) => row.id === keptRead.read.id), false);
    } finally {
      await server.close();
    }
  });
});
