import { applyDueSwitch, gateToken, getCodeByGs1, getCodeBySlug, markExpired, recentDeniedCount, recentDeniedCountForCode, recordScan, upgradeGatePassword, verifiedDomainOwner, verifyGate } from "./data.server";
import { deferAfterResponse, emitEvent } from "./hooks.server";
import { httpRedirect, chooseRoute } from "./rules";
import { canonicalLinkType, linksetDocument, parseGs1Path } from "./gs1";
import { scanPlace } from "./claims";
import { regionFromAcceptLanguage } from "./market";
import { attachScanToken } from "./scan-token";
import { runWebhookWorkerTick } from "./worker.server";
import { renderQrSvg } from "./qr-svg";
import { trustedClientIp, trustedRequestHost } from "./client-ip";
import { ledgerLine, retentionDays, signingSecret } from "./runtime";
import {
  escapeHtml,
  isHttpUrl,
  localeOf,
  nativeContent,
  parseUa,
  passwordNeedsUpgrade,
  safeEqual,
  sha256,
  slugOk,
  withUtm,
  type CodeRow,
} from "./model";

function page(opts: { kicker: string; title: string; body: string; status?: number }): Response {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(opts.title)}</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; background: #f3f4ef; color: #121714;
      font: 16px/1.5 ui-sans-serif, system-ui, sans-serif; }
    main { max-width: 32rem; margin: 0 auto; padding: 3rem 1.25rem 4rem; }
    .kicker { font: 12px/1 ui-monospace, monospace; letter-spacing: 0.16em; text-transform: uppercase; color: #0f6e56; }
    h1 { font: 500 clamp(1.7rem, 7vw, 2.4rem)/1.15 Georgia, serif; margin: 0.75rem 0 1rem; overflow-wrap: anywhere; }
    p { color: #3c4740; overflow-wrap: anywhere; }
    dd, .muted { overflow-wrap: anywhere; }
    a.btn, button { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; max-width: 100%;
      padding: 0.6rem 1rem; background: #0f6e56; color: #f3faf6; text-decoration: none; border: 0; border-radius: 0.5rem;
      font: 500 0.95rem/1.3 inherit; cursor: pointer; white-space: normal; text-align: center; }
    .offer { margin: 0.5rem 0 0; font: 500 1.8rem/1.2 ui-monospace, monospace; letter-spacing: 0.06em; color: #121714; }
    input { width: 100%; min-height: 44px; border: 1px solid #d5dbd2; background: #fffcf7; border-radius: 0.5rem;
      padding: 0 0.75rem; font: inherit; color: inherit; }
    label { display: block; font-size: 0.9rem; margin-bottom: 0.4rem; }
    .card { background: #fffcf7; border: 1px solid #d5dbd2; padding: 1.25rem; margin: 1.25rem 0; }
    .muted { color: #6b756e; font-size: 0.85rem; }
    .err { color: #8f2d2d; }
    dl { display: grid; gap: 0.75rem; }
    dt { font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase; color: #6b756e; }
    dd { margin: 0.15rem 0 0; font-size: 1.15rem; word-break: break-word; }
    svg { width: 100%; height: auto; }
  </style>
</head>
<body>
  <main>
    <p class="kicker">${escapeHtml(opts.kicker)}</p>
    <h1>${escapeHtml(opts.title)}</h1>
    ${opts.body}
    <p class="muted">${escapeHtml(ledgerLine(retentionDays()))}</p>
  </main>
</body>
</html>`;
  return new Response(html, {
    status: opts.status ?? 200,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

function readCookie(header: string | null, name: string): string {
  if (!header) return "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return "";
}

function clientAddress(request: Request): string {
  return trustedClientIp(request.headers, {
    vercel: process.env.VERCEL === "1",
    trustProxy: process.env.SLEET_TRUST_PROXY === "1",
  });
}

async function fingerprint(codeId: string, request: Request): Promise<string> {
  const ua = request.headers.get("user-agent") ?? "";
  const ip = clientAddress(request) || "noip";
  return sha256(`sleet-fp:v1:${signingSecret()}:${codeId}:${ip}:${ua}`);
}

async function landing(code: CodeRow, recorded: boolean): Promise<Response> {
  const payload = code.payload;
  const utm = { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign };
  let body = "";
  if (code.kind === "wifi") {
    body = `<div class="card"><dl>
      <div><dt>Network</dt><dd>${escapeHtml(payload.ssid)}</dd></div>
      <div><dt>Password</dt><dd>${escapeHtml(payload.wifiPassword || "None")}</dd></div>
      <div><dt>Security</dt><dd>${escapeHtml(payload.security)}</dd></div>
    </dl></div>
    <p>Join this network from your device settings. The password is the whole point of the page — it is not a link that can log you in by itself.</p>`;
  } else if (code.kind === "vcard") {
    const payload = code.payload;
    body = `<div class="card"><dl>
      <div><dt>Name</dt><dd>${escapeHtml(`${payload.firstName} ${payload.lastName}`.trim() || payload.org)}</dd></div>
      ${payload.org ? `<div><dt>Organization</dt><dd>${escapeHtml(payload.org)}</dd></div>` : ""}
      ${payload.phone ? `<div><dt>Phone</dt><dd>${escapeHtml(payload.phone)}</dd></div>` : ""}
      ${payload.email ? `<div><dt>Email</dt><dd>${escapeHtml(payload.email)}</dd></div>` : ""}
      ${payload.address ? `<div><dt>Address</dt><dd>${escapeHtml(payload.address)}</dd></div>` : ""}
    </dl></div>
    <p><a class="btn" href="${escapeHtml(`${code.slug}.vcf`)}">Save contact</a></p>`;
  } else if (code.kind === "sms") {
    body = `<p><a class="btn" href="${escapeHtml(nativeContent("sms", payload, utm))}">Send the message</a></p>`;
  } else if (code.kind === "email") {
    body = `<p><a class="btn" href="${escapeHtml(nativeContent("email", payload, utm))}">Write the email</a></p>`;
  } else if (code.kind === "phone") {
    body = `<p><a class="btn" href="${escapeHtml(nativeContent("phone", payload, utm))}">Call ${escapeHtml(payload.phone)}</a></p>`;
  } else if (code.kind === "text") {
    body = `<div class="card"><p>${escapeHtml(payload.text)}</p></div>`;
  } else if (code.kind === "event") {
    body = `<div class="card"><dl>
      <div><dt>When</dt><dd>${escapeHtml(payload.start || "See the calendar file")}</dd></div>
      ${payload.location ? `<div><dt>Where</dt><dd>${escapeHtml(payload.location)}</dd></div>` : ""}
    </dl></div>
    <p><a class="btn" href="${escapeHtml(`${code.slug}.ics`)}">Add to calendar</a></p>`;
  } else if (code.kind === "offer") {
    const pageUrl = payload.url.trim();
    body = `<div class="card">
      ${payload.offerTitle ? `<p>${escapeHtml(payload.offerTitle)}</p>` : ""}
      <p class="offer">${escapeHtml(payload.offerCode)}</p>
      ${payload.offerNote ? `<p>${escapeHtml(payload.offerNote)}</p>` : ""}
    </div>
    ${isHttpUrl(pageUrl) ? `<p><a class="btn" href="${escapeHtml(withUtm(pageUrl, utm))}">Open the offer</a></p>` : ""}`;
  } else {
    body = `<p>This symbol does not have a page to show.</p>`;
  }
  if (code.kind === "wifi" || code.kind === "text") {
    const svg = (await renderQrSvg(nativeContent(code.kind, payload, utm), code.design)).replace(/<\?xml[^>]*>/, "");
    body += `<div class="card">${svg}<p class="muted">A static symbol of the same payload, if you need to pass it to another camera.</p></div>`;
  }
  body += recorded
    ? `<p class="muted">This visit was added to the owner's scan ledger. No precise location is stored.</p>`
    : `<p class="muted">Static symbol. This visit is not recorded.</p>`;
  return page({ kicker: "Sleet", title: code.name, body });
}

function redirect(to: string): Response {
  return new Response(null, {
    status: 302,
    headers: { location: to, "cache-control": "no-store", "referrer-policy": "strict-origin-when-cross-origin" },
  });
}

function requestHost(request: Request): string {
  return trustedRequestHost(new URL(request.url).host, request.headers, {
    vercel: process.env.VERCEL === "1",
    trustProxy: process.env.SLEET_TRUST_PROXY === "1",
  });
}

export async function handleResolve(request: Request): Promise<Response> {
  const url = new URL(request.url);
  deferAfterResponse(runWebhookWorkerTick(), request);
  const gs1 = parseGs1Path(url.pathname);
  let file: "" | "vcf" | "ics" = "";
  let slug = gs1 ? "" : decodeURIComponent(url.pathname.split("/").filter(Boolean)[1] ?? "");
  if (!gs1 && slug.endsWith(".vcf")) {
    file = "vcf";
    slug = slug.slice(0, -4);
  } else if (!gs1 && slug.endsWith(".ics")) {
    file = "ics";
    slug = slug.slice(0, -4);
  }
  if (!gs1 && !slugOk(slug)) return page({ kicker: "Sleet", title: "Unknown symbol", body: "<p>This short link does not exist.</p>", status: 404 });
  const hostOwner = await verifiedDomainOwner(requestHost(request));
  const loaded = gs1 ? await getCodeByGs1(gs1.gtin, gs1.lot, gs1.serial, hostOwner) : await getCodeBySlug(slug);
  const code = loaded && !gs1 ? await applyDueSwitch(loaded) : loaded;
  if (!code) return page({ kicker: "Sleet", title: "Unknown symbol", body: "<p>This short link does not exist.</p>", status: 404 });
  if (hostOwner && hostOwner !== code.userId) return page({ kicker: "Sleet", title: "Unknown symbol", body: "<p>This short link does not exist.</p>", status: 404 });

  const ua = parseUa(request.headers.get("user-agent") ?? "");
  const utm = { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign };

  if (!code.tracked) {
    if (code.kind === "link" || code.kind === "smart") {
      const dest = httpRedirect(code, ua, utm);
      if (!dest) return page({ kicker: "Sleet", title: "Broken symbol", body: "<p>The destination is not a valid link.</p>", status: 422 });
      return redirect(dest);
    }
    return landing(code, false);
  }

  const fp = await fingerprint(code.id, request);
  const region = coarseRegion(request);
  const place = scanPlace(request.headers);
  const meta = {
    codeId: code.id,
    userId: code.userId,
    fingerprint: fp,
    device: ua.device,
    os: ua.os,
    browser: ua.browser,
    referrer: request.headers.get("referer") ?? "",
    locale: localeOf(request.headers.get("accept-language")),
    country: place.country,
    region: place.region,
    city: place.city,
  };

  async function log(outcome: string, routeKey = "") {
    const result = await recordScan({ ...meta, outcome, routeKey });
    if (!result.recorded) return result;
    await emitEvent(code!.userId, "scan.recorded", {
      code_id: code!.id,
      slug: code!.slug,
      name: code!.name,
      outcome,
      device: ua.device,
      os: ua.os,
      browser: ua.browser,
      country: place.country,
      region: place.region,
      city: place.city,
      route_key: routeKey,
      is_unique: result.unique,
      scan_id: result.scanId,
    }, request);
    return result;
  }

  if (code.effective !== "active") {
    if (code.effective === "expired" && code.status === "active" && !code.blockedByCampaign) {
      const flipped = await markExpired(code.userId, code.id);
      if (flipped) {
        await emitEvent(code.userId, "code.expired", { code_id: code.id, slug: code.slug, name: code.name }, request);
      }
    }
    await log(code.effective);
    const copy: Record<string, string> = {
      paused: (code.blockedByCampaign && code.campaignMessage) || "The owner paused this code. The print can stay up — the destination will not open until it is resumed.",
      expired: code.expiredMessage || (code.blockedByCampaign ? code.campaignMessage : "") || "This code is no longer active.",
      scheduled: (code.blockedByCampaign && code.campaignMessage) || "This code is not live yet.",
      archived: "This code has been retired.",
    };
    return page({
      kicker: code.effective,
      title: code.name,
      body: `<p>${escapeHtml(copy[code.effective] ?? "Unavailable.")}</p>`,
      status: code.effective === "archived" ? 410 : 200,
    });
  }

  if (request.method === "POST") {
    const form = await request.formData().catch(() => null);
    if (form?.get("fence") !== "1") {
      const denied = await recentDeniedCount(code.id, fp);
      const deniedAll = await recentDeniedCountForCode(code.id);
      if (denied >= 8 || deniedAll >= 30) {
        return passwordForm("Too many attempts. Wait fifteen minutes and try again.", 429);
      }
      const password = String(form?.get("password") ?? "");
      const ok = await verifyGate(password, code.passwordHash);
      if (!ok) {
        await log("denied");
        return passwordForm("That password is not right.");
      }
      const hash = passwordNeedsUpgrade(code.passwordHash)
        ? await upgradeGatePassword(code.userId, code.id, password)
        : code.passwordHash;
      const token = await gateToken(hash, code.slug);
      const headers = new Headers({
        location: url.pathname,
        "cache-control": "no-store",
      });
      const secure = url.protocol === "https:" ? "; Secure" : "";
      headers.append(
        "set-cookie",
        `sleet_pass_${code.slug}=${encodeURIComponent(token)}; HttpOnly; Path=/r/; SameSite=Lax; Max-Age=86400${secure}`,
      );
      return new Response(null, { status: 303, headers });
    }
  }

  if (code.hasPassword) {
    const token = readCookie(request.headers.get("cookie"), `sleet_pass_${code.slug}`);
    const expected = await gateToken(code.passwordHash, code.slug);
    if (!token || !safeEqual(token, expected)) {
      await log("challenge");
      return passwordForm("");
    }
  }

  if (code.kind === "gs1" && (request.headers.get("accept") ?? "").includes("application/linkset+json")) {
    return linkset(code, url.href.split("?")[0] ?? url.href);
  }

  if (file) return nativeFile(code, file);

  if (code.kind === "place" || code.kind === "video" || code.kind === "social") {
    const dest = withUtm(code.payload.url.trim(), utm);
    if (!isHttpUrl(dest)) {
      await log("invalid");
      return page({ kicker: "Sleet", title: "No destination", body: "<p>This symbol does not have a valid link.</p>", status: 422 });
    }
    const logged = await log("redirect");
    if (logged.capped) return await cappedPage(code, request);
    return redirect(logged.scanId ? attachScanToken(dest, logged.scanId) : dest);
  }

  if (code.kind === "link" || code.kind === "smart" || code.kind === "gs1") {
    const linkType = code.kind === "gs1" ? canonicalLinkType(url.searchParams.get("linkType") ?? "") || "gs1:pip" : "";
    const choice = chooseRoute(code, ua, utm, {
      lang: coarseLang(request),
      region,
      linkType,
    });
    if (!choice.dest) {
      await log("invalid");
      return page({ kicker: "Sleet", title: "No destination", body: "<p>This symbol does not have a valid link for this device.</p>", status: 422 });
    }
    const logged = await log("redirect", choice.key);
    if (logged.capped) return await cappedPage(code, request);
    const location = logged.scanId ? attachScanToken(choice.dest, logged.scanId) : choice.dest;
    return redirect(location);
  }

  const viewed = await log("view");
  if (viewed.capped) return await cappedPage(code, request);
  return landing(code, true);
}

async function cappedPage(code: CodeRow & { userId: string }, request: Request): Promise<Response> {
  const flipped = await markExpired(code.userId, code.id);
  if (flipped) {
    await emitEvent(code.userId, "code.expired", { code_id: code.id, slug: code.slug, name: code.name }, request);
  }
  return page({
    kicker: "expired",
    title: code.name,
    body: `<p>${escapeHtml(code.expiredMessage || "This code is no longer active.")}</p>`,
  });
}

function nativeFile(code: CodeRow, file: "vcf" | "ics"): Response {
  const utm = { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign };
  if (file === "vcf" && code.kind === "vcard") {
    return new Response(nativeContent("vcard", code.payload, utm), {
      headers: {
        "content-type": "text/vcard; charset=utf-8",
        "content-disposition": `attachment; filename="${code.slug}.vcf"`,
        "cache-control": "no-store",
      },
    });
  }
  if (file === "ics" && code.kind === "event") {
    return new Response(nativeContent("event", code.payload, utm), {
      headers: {
        "content-type": "text/calendar; charset=utf-8",
        "content-disposition": `attachment; filename="${code.slug}.ics"`,
        "cache-control": "no-store",
      },
    });
  }
  return page({ kicker: "Sleet", title: "Unknown symbol", body: "<p>This short link does not exist.</p>", status: 404 });
}

function coarseLang(request: Request): string {
  const first = (request.headers.get("accept-language") ?? "").split(",")[0]?.trim().toLowerCase() ?? "";
  const lang = first.split("-")[0] ?? "";
  return /^[a-z]{2}$/.test(lang) ? lang : "";
}

function coarseRegion(request: Request): string {
  const raw = request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || "";
  if (/^[A-Za-z]{2}$/.test(raw) && raw.toUpperCase() !== "XX") return raw.toUpperCase();
  return regionFromAcceptLanguage(request.headers.get("accept-language"));
}

function linkset(code: { routes: { linkType: string; url: string; lang: string; region: string }[] }, anchor: string): Response {
  return new Response(JSON.stringify(linksetDocument(anchor, code.routes)), {
    status: 200,
    headers: { "content-type": "application/linkset+json; charset=utf-8", "cache-control": "no-store" },
  });
}

function passwordForm(error: string, status = 200): Response {
  return page({
    kicker: "Protected",
    title: "This code asks for a password",
    body: `${error ? `<p class="err">${escapeHtml(error)}</p>` : "<p>The destination stays closed until the password is entered on this page.</p>"}
      <form method="post">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" autocomplete="current-password" required minlength="8" />
        <p><button type="submit">Continue</button></p>
      </form>`,
    status,
  });
}
