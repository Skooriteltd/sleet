# Sleet shipping backlog

Tracked from the production review. Status is against this workspace, not a live deploy. Do not describe Sleet as a certified GS1 resolver.

Gates: **Pilot** (controlled launch) · **Self-serve** (open accounts) · **API GA** · **GS1 claim** (external report only) · **Statements** (the four product sentences).

| Status | Meaning |
|---|---|
| Done | Acceptance is met in this tree |
| External | Needs a phone, a lab, or a production env sheet |
| Out of scope | Explicitly not this backlog |

## Pilot

### SLEET-101 · Signing secret
**Status:** Done

Production refuses `BETTER_AUTH_SECRET` under 32 bytes. Dev uses a fixed non-production fallback. The same secret signs scan tokens, host proofs, and fingerprints.

**QA:** `ship.test.ts` throws in production when the secret is missing. Grep shows no public `sleet-scan-token-v1` constant.

### SLEET-102 · Cron authentication
**Status:** Done

`/api/cron/webhooks` accepts only `Authorization: Bearer CRON_SECRET`. `x-vercel-cron` is not proof. There is no fallback to the signing secret. Production checks require the cron secret to be at least 16 characters.

**QA:** `cron.test.ts`.

### SLEET-103 · Hard scan cap
**Status:** Done

`claimSuccessSlot` increments `success_count` only while `scan_limit` is null or `success_count` is still under the cap. `redirect` and `view` consume a slot. `denied`, `challenge`, `outside`, and `invalid` do not. Two concurrent successes at limit 1 produce one winner.

**QA:** `slot.test.ts` and the database test’s concurrent claim.

### SLEET-104 · Scan privacy
**Status:** Done

No raw IP is stored. The fingerprint is SHA-256 of the signing secret, code id, trusted IP or `noip`, and user agent. The referrer keeps origin and path only, 300 characters max. Country, device, and locale are stored.

**QA:** `referrerPath` strips query and fragment. Scan CSV has no fingerprint column.

### SLEET-105 · Webhook SSRF
**Status:** Done

Endpoints are public HTTPS on port 443, with no userinfo and no redirects. DNS is resolved first, then the request is dialed to the pinned public address. A mix of public and private answers is refused.

**QA:** `guard.test.ts`.

### SLEET-106 · Signup
**Status:** Done

Accounts are open. `SLEET_OPEN_SIGNUP=0` closes the door and then requires an unaccepted invite. The gate still runs on `POST /api/auth/sign-up/email` before Better Auth, for JSON and form bodies. A body that cannot be read is denied while the door is closed. A known network can create 8 accounts an hour. The login screen offers create-account unless the door is closed.

**QA:** `signupOpen({})` is true. `signupOpen({ SLEET_OPEN_SIGNUP: "0" })` is false. `signupGate` still denies an unknown email when closed.

### SLEET-107 · Sample data
**Status:** Done

Sample seed refuses in production, after any scan, and when the studio already has symbols. The buttons render only when `fetchPublicConfig().sample` is true.

**QA:** `seedSample` guards. Overview and Codes hide the buttons unless that flag is set.

### SLEET-108 · Password attempts
**Status:** Done

Eight denied tries per fingerprint per 15 minutes, and 30 per symbol per 15 minutes, return 429. The destination stays closed until the password is entered.

**QA:** Resolve path uses `recentDeniedCount` and `recentDeniedCountForCode` before `verifyGate`.

### SLEET-109 · Print contrast and quiet zone
**Status:** Done

Foreground and eyes must be darker than the background at 4.5:1 relative luminance. Print files require a 4-module quiet zone. A center mark forces error correction H. A stored margin under 4 is allowed for a preview and is marked not for print.

**QA:** `print.test.ts` rejects margin 2. `qr-svg.test.ts` decodes a margin-4 PNG. `validateInput` rejects low contrast.

### SLEET-110 · Scan retention
**Status:** Done

Default retention is 180 days, clamped to 30–730. Cron deletes at most 500 scan rows per run. Symbol counters stay lifetime totals. Windowed reports read the rows that remain.

**QA:** `retentionDays` clamps out-of-range values. `purgeExpiredScans` uses `limit 500`.

### SLEET-111 · Report window
**Status:** Done

Series, devices, countries, and closed outcomes follow the selected window. Studio default is 30 days. API default is 14 days when no window is sent. `scans_7d` and `unique_7d` stay a fixed week. “In market, no scan in 14 days” stays a fixed attention rule. Latest scans are not windowed.

**QA:** Overview and code analytics pass the same `ReportWindow`. API notes state the 14-day default.

### SLEET-112 · Geofence honesty
**Status:** Done

The fence page says the phone report can be forged, is checked once, and is not stored. It is not treated as access control. The password page says the destination stays closed.

**QA:** Copy in the composer, campaign fence, API notes, and the scan page.

### SLEET-113 · Phone scan of printed stock
**Status:** External

A symbol from a press file must scan on a physical phone camera. An in-repo PNG decode is not that test.

**QA:** Print a margin-4 file and scan it with a phone. Do not close this from a screenshot.

## Self-serve

### SLEET-201 · API rate limits
**Status:** Done

60 requests per minute per key. 30 per minute anonymous, keyed by trusted IP or one shared bucket. Trusted IP is `x-real-ip` only when `VERCEL=1` or `SLEET_TRUST_PROXY=1`. `X-Forwarded-For` is ignored. 429 sends `Retry-After` as the seconds left in the window. `last_used_at` moves at most once a minute, and not on 401, 403, or 429.

**QA:** `trustedClientIp` tests. `takeRateHit` returns remaining seconds. `touchKey` SQL is conditional on 60 seconds.

### SLEET-202 · Idempotency
**Status:** Done

`Idempotency-Key` on `POST` `/codes`, `/codes/bulk`, `/campaigns`, `/touchpoints`, and `/webhooks`. The key is claimed before the create. The same key and body replay for 24 hours when the stored status is under 500. A different body is 409 `idempotency_conflict`. A key still in progress is 409 `idempotency_in_progress`. Keys are printable ASCII, 128 characters or fewer. A blank key means no idempotency. A 500 or a throw drops the claim. A finish failure is logged and the successful response is still returned.

**QA:** Database test covers claim, finish, and a second claim. Route returns the two 409 codes.

### SLEET-203 · Erase studio
**Status:** Done

Erase deletes scans, symbols, campaigns, touchpoints, webhook deliveries, jobs, webhooks, API keys, idempotency keys, and studio settings. It does not delete the auth user or platform roles. It is not wrapped in a fake transaction across pool connections.

**QA:** `eraseWorkspace` statement list. Confirm still refuses to touch auth tables.

### SLEET-204 · Inventory segments
**Status:** Done

`listCodes` filters `live`, `watch`, `archived`, or `all` in SQL, using the same effective status as the studio (pause, schedule, expiry, success cap, campaign window). Counts cover the search for the whole studio, not the loaded page. The default segment is live. CSV export walks the selected segment up to 50 pages (2,000 rows). `GET /api/v1/codes` accepts `segment` and returns `counts`.

**QA:** Database test: an expired cap is `watch`, a live symbol stays `live`.

### SLEET-205 · Small screens
**Status:** Done

Studio tables drop wide columns under `md` / `lg`. Inputs, selects, and textareas use `min-width: 0` and `max-width: 100%`. Window controls and the account control meet a 44px target. The composer preview is first on a narrow screen. Login does not cover the form with a full panel. Scan pages (password, fence, closed, static landing) wrap long titles, copy, and buttons.

**QA:** Browser smoke of studio routes reported no horizontal overflow. Visitor HTML sets `overflow-wrap: anywhere` and `max-width: 100%` on actions.

### SLEET-206 · Production checks
**Status:** Done

Developers shows signing secret, cron secret, signup mode, retention, and database. States are ready, dev, or blocked. Secret values are never included. This preview reads as dev, not blocked. Open signup in production is dev (flagged), not a failure. Missing secret, cron, or Postgres in production is blocked.

**QA:** `productionChecks` tests. The JSON fixture does not contain `BETTER_AUTH_SECRET`.

### SLEET-207 · Unbiased ids
**Status:** Done

Slugs, API keys, and webhook secrets use rejection sampling. Webhook secrets are `whsec_` plus 36 hex characters. API keys are `slt_live_…`.

**QA:** `unbiasedIndex(62, 62)` rejects the biased bytes.

### SLEET-208 · Overview weight
**Status:** Done

Overview queries share one `Promise.all`. Placement yield is one grouped query. The chart is the dependency-free SVG in `chart.tsx`. Recharts is not imported.

**QA:** Confirm `src` has no `recharts` import.

### SLEET-209 · Spreadsheet-safe export
**Status:** Done

Scan CSV and symbol CSV neutralize cells that start with `=`, `+`, `-`, or `@`, including when the cell also contains a comma or quote. Scan CSV columns are time, symbol, device, os, browser, language, outcome, closed, country.

**QA:** `report.test.ts` covers `Harbor, spring` and `=cmd`. `csvCell("=a,b")` is quoted after the quote prefix.

### SLEET-210 · Open studio, bounded
**Status:** Done

Creating a symbol, campaign, placement, webhook, key, or person stops at a fixed ceiling: 200 symbols, 40 campaigns, 40 placements, 10 webhooks, 10 live keys, 20 people. Revoking a key or removing a person frees that slot. There is no plan and no card. The same ceiling applies to the API, because it uses the same create functions.

**QA:** `overStudioLimit(200, 1, 200)` is true. A create past the count returns the ceiling sentence and does not insert. The count is one atomic upsert, so two creates cannot both pass the ceiling.

### SLEET-211 · Open the door and leave it
**Status:** Done

Email accounts confirm the address before a session exists, and a forgotten password sends a one-hour link, when `RESEND_API_KEY` and `SLEET_MAIL_FROM` are set. Production signup returns 503 until mail, the client address, Postgres, the signing secret, and the cron secret are in place. Signup is paced per network, or one shared pace if the address is missing. A person who is invited keeps their own studio and switches from the sidebar. Daily scan totals are kept after visit rows are deleted. A keyed hash is kept with them, so a return visit is not counted as a new person. Webhook secrets are encrypted at rest. A phone location is not collected and does not open or close a link. The PNG a customer downloads decodes back to the same URL.

**QA:** `ship.test.ts` covers the letter, the sealed secret, and the production checks. `qr-svg.test.ts` decodes the PNG bytes. The database test focuses a grant instead of hiding the other studio.

## API GA

### SLEET-301 · Idempotency reclaim
**Status:** Done

A status-0 row older than 60 seconds can be reclaimed only when the body hash matches. The SQL clock is the authority. A different hash is not stolen. Cron deletes status-0 rows older than 2 minutes, finished keys older than 24 hours, and rate buckets whose window started more than 2 minutes ago.

**QA:** Database test ages `idem-stale` by 2 minutes, refuses the other hash, and accepts the matching hash once.

### SLEET-302 · Webhook signature
**Status:** Done

Signature is HMAC-SHA256 over `timestamp + "." + raw body`. Headers are `x-sleet-timestamp` and `x-sleet-signature: sha256=<hex>`. List endpoints show the first 10 characters of the secret. The full secret is returned once at create. Secrets are encrypted at rest (SLEET-211). The list never returns the sealed value.

**QA:** Frozen vector in `ship.test.ts`: secret `whsec_test`, timestamp `1700000000`, the `evt_1` body, hex `1ae00d5341e41e001c724f61a7531cd0e152c038215c23d32255d2534d390a06`.

### SLEET-303 · Webhook retry
**Status:** Done

Backoff is 30s, 120s, 600s, 1800s, then the job is dropped. A redirect is a failure and is not followed. If one endpoint fails, endpoints that already accepted that event are not posted again. The accepted-id list stays on the job and out of the JSON body. Receivers still get a stable event id. `code.expired` can be subscribed in the studio. It fires when a symbol’s own cap or date closes it, not when a campaign is merely holding it.

**QA:** `pendingWebhookIds`, `withDelivered`, and `webhookEnvelope` tests. Database test holds a job and stores `_delivered`.

### SLEET-304 · API catalog
**Status:** Done

`GET /api/v1` lists the implemented routes, including webhook list, test, and delete. Notes cover the 60-second reclaim, lifetime counters versus windowed rows, fence honesty, and that a linkset is not a scan.

**QA:** `API_CATALOG` includes `GET/DELETE /api/v1/webhooks` and `POST /api/v1/webhooks/:id/test`. The Developers reference renders that list.

### SLEET-305 · Browser clients
**Status:** Done

CORS allows `Idempotency-Key` and exposes `Retry-After`. The try box on Developers can send an idempotency key on POST and prints `Retry-After` when present.

**QA:** `access-control-allow-headers` and `access-control-expose-headers` in `rest.server.ts`.

## GS1 claim

### SLEET-401 · Digital Link subset
**Status:** Done

Application identifiers 01, 10, and 21. Link types are product page, instructions, certification, and passport. Qualifiers are printable ASCII, 1–20 characters, no slash or space. Linkset documents use full `https://gs1.org/voc/…` keys. `hreflang` is set only when language or region is set. The anchor has no query.

**QA:** `gs1.test.ts`.

### SLEET-402 · Linkset is not a scan
**Status:** Done

`Accept: application/linkset+json` does not record a scan. The password still applies. A fence does not block the linkset.

**QA:** Resolve order: password, then linkset, then fence.

### SLEET-403 · No certification language
**Status:** Done

Source copy does not say certified, conformant, or “GS1 resolver.”

**QA:** Search `src` for those phrases. Keep it empty.

### SLEET-404 · Conformance report
**Status:** External

A GS1 conformance report has to come from the programme, not from this repo. Do not close this ticket in an app change.

## Ops

### SLEET-501 · Scheduled maintenance
**Status:** Done

`vercel.json` calls `/api/cron/webhooks` every 5 minutes. The handler drains webhook jobs and runs the retention, idempotency, and rate-bucket purge. A mail summary on that same route must not stop the drain if sending fails.

**QA:** Cron route calls both. Auth is SLEET-102.

### SLEET-502 · Production environment sheet
**Status:** External

The in-app checklist (SLEET-206) is the part this repo can show. A filled production sheet (real `DATABASE_URL`, secret lengths confirmed on the deploy, cron secret present, signup mode chosen) is a human sign-off. The preview database is not that sign-off.

## Statements

These tickets exist so the four sentences can be said without a footnote. Do not rebuild what is already true.

Already true, leave it:

- One inventory and one composer. Types today: website link, smart link, GS1, contact, Wi-Fi, SMS, email, phone, text, calendar event.
- A tracked link points at any website or store. The short path stays in the ink. The URL can change later.
- A symbol and a campaign already chart scans by day, with a CSV of each row’s time.
- Print files are SVG and PNG. A tracked file stays locked until the host is verified. Quiet zone stays 4 modules.
- Creating a tracked code does not check a plan or a card. Accounts are open (SLEET-106) and each studio is capped (SLEET-210). “Free” means no charge, not an unbounded database.

### SLEET-601 · Place
**Status:** Done

A type named Place. Fields: place name, street address, and one https maps link. Static ink is that link, so the camera opens the map. Tracked ink is the short path; the scan is recorded, then the phone is sent to the current map. Saving a new address or link does not change the printed path. The visitor’s own GPS is not read and not stored.

**QA:** Create both modes. A tracked edit changes the redirect and not the slug. A non-https maps value is rejected. No latitude or longitude column is written for the scan.

### SLEET-602 · Coupon or voucher
**Status:** Done

A type named Offer. Fields: title, the code or voucher text, an optional https page, an optional note. Tracked by default. The phone sees the voucher in large type and the page link when one was set. Static ink is the page link, or the voucher text when there is no page. A later edit of the voucher text is what a new scan shows. The printed path does not change.

**QA:** Scan a tracked offer and read the new text after an edit. Expiry and the scan cap, when set, stop the page the same way they stop a link.

### SLEET-603 · YouTube and social
**Status:** Done

Two types in the picker, YouTube and Social. Both are tracked links with a host check, not a new renderer.

- YouTube allows `youtube.com`, `m.youtube.com`, `youtu.be`, and `youtube-nocookie.com`.
- Social allows `facebook.com`, `fb.com`, `m.facebook.com`, `twitter.com`, `x.com`, and `mobile.twitter.com`.

Anything else is rejected. The inventory shows the type name, not a generic link. Changing the video or the profile changes the redirect only.

**QA:** A facebook.com and an x.com URL save. A look-alike host and a non-https URL do not. The slug is stable across an edit.

### SLEET-604 · Contact and calendar that a phone will open
**Status:** Done

The contact and event types already build a vCard and an iCalendar. The tracked page hands the phone a `data:` link. iOS drops those, so “save contact” and “add to calendar” fail on the phones that scan print.

Serve the file from the short link:

- `GET /r/:slug.vcf` as `text/vcard`
- `GET /r/:slug.ics` as `text/calendar; charset=utf-8`

The button on the page uses that same-origin URL. A static symbol still contains the vCard or the calendar payload itself, so a camera can offer the contact or the event with no round trip. Show the phone, email, and address on the contact page, not only inside the file. Do not shift the event: store the start and end the user typed, and write `DTSTART` / `DTEND` only when both parse.

**QA:** The vCard and calendar responses are https URLs with the right content type, not `data:`. A unit test locks an all-day or timed event to the typed clock time. The contact page HTML includes the address when one was saved.

### SLEET-605 · Clear type list
**Status:** Done

The new-symbol screen groups types so the list stays readable after 601–603:

- Go somewhere: Link, YouTube, Social, Place, Smart link
- Hand something over: Offer, Contact, Event, Wi-Fi, Text
- Reach someone: Phone, SMS, Email
- On a pack: GS1 Digital Link

The inventory can be narrowed to one type. The row still shows the type and whether the ink is a short link or a static payload.

**QA:** Every kind is reachable from the picker. Filtering to Offer hides a Link. Mobile at 390px does not scroll sideways.

### SLEET-610 · Place of the scan, in most cases
**Status:** Done

A scan row stores a country, a region, and a city only when the edge sends them: `x-vercel-ip-country`, `x-vercel-ip-country-region`, `x-vercel-ip-city`, and `cf-ipcountry` / `cf-ipcity` when those are the headers present. Stop writing the language region into the country column. Language stays on the row for routing and for the language field. Do not store latitude, longitude, or the IP. The symbol report, the campaign report, the CSV, and the scan API show city and country, and they count how many scans had no place.

**QA:** A fixture request with `x-vercel-ip-city: Lagos` and `x-vercel-ip-country: NG` stores Lagos / NG. A request with only `Accept-Language: en-GB` stores a blank country, not GB. The CSV header includes `city` and `region`. No column holds a raw address.

### SLEET-611 · Unique users
**Status:** Done

“Unique users” on a symbol and on a campaign is the number of distinct scan fingerprints in the selected window. The lifetime figure is the number of distinct fingerprints ever recorded for that code. A fingerprint already seen does not increase the count on a later day. The 24-hour reset goes away. The label is Unique users. Under the number, one line: “One device and network on this code. Not a named person.” Do not rewrite counts already stored. New scans follow the rule. Windowed reports compute distinct fingerprints from the rows still kept, so they do not trust the old flag.

**QA:** Two scans, same fingerprint, 25 hours apart, one unique. A second fingerprint makes two. The report for a 7-day window equals `count(distinct fingerprint)` in that window. The definition line is on the symbol and the campaign.

### SLEET-612 · Campaign performance from those facts
**Status:** Done

The campaign page already has a day chart, totals, countries, and members. After 610 and 611 it must use the same place list and the same unique-user definition, and the member table must use the window, not the lifetime counters, when a window is selected. Export of the campaign’s scans includes time, device, unique flag, city, region, and country.

**QA:** A campaign of two symbols, scanned in two cities, shows both places and one combined unique count. The CSV matches the rows.

### SLEET-613 · Printable file for a press
**Status:** Done

SVG and PNG stay. Add one PDF page of the same symbol, vector paths, same quiet zone, no raster fallback. Offered beside SVG and PNG on the symbol, in the press packet, and as `GET /api/v1/codes/:id/image.pdf`. A tracked symbol still returns 409 until the host is verified. Do not add EPS or JPEG.

**QA:** The PDF opens as a single page, the path count matches the SVG modules, and the unverified tracked case is 409.

### SLEET-614 · Edit after printing covers every tracked type
**Status:** Done

Already true for a link, a smart link, and a GS1 symbol. Extend the same rule to Place, Offer, YouTube, Social, and to a contact or event that was saved as tracked. The studio copy on a static symbol stays: these details are baked in and cannot be changed on paper that is already out.

**QA:** For each tracked type, change the payload, resolve again, and assert the slug and the GS1 path are unchanged while the body or the redirect is the new value.

## Verticals

Taken from [QR Media Tracker](https://www.qrmedia.com.au/qr-codes/qr-code-tracking-analytics/) and the [QR.NET scanner](https://qr.net/scan). Already shipped, so not reopened: URL, phone, SMS, email, vCard, calendar, colour, logo, expiry, bulk create, edit-after-print, PNG, SVG, PDF, device and OS, custom date window, and a campaign list. vCard covers meCard. JPG and GIF stay refused (SLEET-613).

### SLEET-701 · Hour of day
**Status:** Done

Scans store a timestamp. The chart is one bucket per day, so a morning and an evening in the same day look the same. For the selected window, the symbol, the campaign, and the overview show counts for hours 0–23. Label the axis UTC. Do not draw a thirty-day hourly line.

**QA:** Two scans on the same UTC day, in different hours, increment two buckets. A scan at 00:30 and one at 23:30 do not merge.

### SLEET-702 · Campaigns on one window
**Status:** Done

The campaign table uses lifetime counters, so two campaigns cannot be compared for the same dates. Reuse the overview window and show scans and unique users per campaign inside it. Keep the lifetime numbers only if the column says lifetime.

**QA:** Two campaigns. Scans in the window land on one. The table follows the window, not the lifetime totals.

### SLEET-703 · Which medium is working
**Status:** Done

A touchpoint already has a medium: poster, billboard, flyer, and the rest. The overview ranks each placement, not the medium. Add one rollup for the window: scans, unique users, and yield by medium. An unknown medium stays in Other.

**QA:** Two posters and one billboard. The poster row is the sum of both posters.

### SLEET-704 · Open a tag in one click
**Status:** Done

Inventory search already matches the tag string. There is no list of groups. Show the distinct tags in the workspace, each with a count. Choosing one filters the inventory to symbols that carry it. Do not add a second tagging system.

**QA:** A symbol tagged `spring` appears under that tag and not under `winter`. The count matches the filtered list.

### SLEET-705 · One scheduled destination
**Status:** Done

Expiry stops a symbol. It does not move it. A tracked link, smart link, place, video, or social symbol can hold one next URL and a switch time. Before that time the current URL is served. At that time the next URL becomes current and the switch clears. The slug does not change. A static symbol cannot schedule this.

**QA:** Resolve before the time returns the old URL. Resolve after returns the new URL. The slug is the same. A second switch is refused while one is still pending.

### SLEET-706 · Someone else in the workspace
**Status:** Done

One login owns the symbols. Invite an email as editor or viewer. An editor can create and edit. A viewer can read reports and cannot write, delete, or change the host. They sign in with their own account and see this workspace’s symbols. Revoking access hides those symbols on the next request. They cannot erase the workspace.

**QA:** A viewer’s write is rejected. An editor’s edit is stored. After revoke, both get the same not-found as a stranger. The owner still can.

### SLEET-707 · Read a code with the camera
**Status:** Done

`qr.net/scan` is a browser camera, no app, and an optional saved history. Add a page that decodes a QR on the device. Do not upload the camera frame. Show the text. If it is an http or https URL, offer to open it. A signed-in user may keep the decoded text and the time, and can delete a row. A signed-out user gets no history.

**QA:** A fixture image decodes to the expected string with no request that carries the image. History is empty until sign-in, and a deleted row stays deleted.

## Infrastructure

The brand is symbol management and intelligence for vertical markets: the registry, the routing, and the record under a connected physical thing. The tickets below are the gaps between that and what this tree actually does. Each one names the operation that hurts today. Do not build them as generic QR features, and do not describe a fence, a unique count, or a GS1 path as more than they are.

Intelligence is the bar for the next build, before the vertical tickets. A workspace, a campaign, and a symbol must show performance, the trend, the place, and engagement on one reading. Every scan must say when, where, and how, in the studio, the file, and the API. A daily email and a weekly email must carry that same reading, and the weekly one goes out on the weekday the owner chooses. Every symbol must be able to wear the workspace brand.

Already in the product, and not a reason to close the tickets below: QR marks of these payloads (link, video, social, place, smart route, offer, contact, event, Wi-Fi, text, phone, SMS, email, GS1-shaped path), lifecycle (pause, schedule, cap, expire, archive, campaign window), one scheduled destination, device and market routing, scan totals, a daily chart, hour, device mix, city list, medium, campaign reports, a one-line scan sentence on the studio screens, a daily brief and a weekly brief on the weekday the owner chooses, a workspace brand that new symbols start from, scoped API keys, idempotent creates, signed webhooks. Each QR can set colors, module shape, eyes, frame, banner text, and a center mark. The public maker can set the same except the mark. A unique is one device and network on that symbol, not a named customer. A city is kept only when the network sends one. There is no map pin. A fence is stored and is not enforced. Sleet is not a certified GS1 resolver (SLEET-404). The mark is QR only. A barcode is SLEET-819. Data Matrix is SLEET-801.

Build 801 through 814. 819 is the barcode mark and can be built with 801. Neither ticket adds a payload. 815, 816, 817, and 818 are done in this tree. 805, 806, and 808 use the reading from 815. They do not invent a second dashboard.

An open ticket is not done until its **Done when** and its **QA** both hold. Pain is the reason. Now is this tree. Do not widen a ticket while building it. A viewer can read and cannot write. An editor can write unless the ticket says owner only. A pause, an archive, and a cap still take effect immediately. No ticket stores a raw IP, a fingerprint in a file the customer downloads, or a handset coordinate.

### SLEET-801 · Data Matrix for the pack
**Status:** Open

**Pain.** Food, pharma, and industrial packs are often specified as GS1 Data Matrix. A converter who can only hand over a QR code is not the system on that line, so the brand keeps a second tool for the pack mark.

**Now.** The only mark is a QR code. There is no Data Matrix.

**Done when.** A tracked symbol can be downloaded as a Data Matrix of the same path the QR encodes, as SVG and as PNG. Choosing Data Matrix does not change the slug, the destination, or the scan record. The QR file of that symbol still decodes to the same path. A quiet zone under the Data Matrix minimum is marked not for print and is still downloadable for a preview. A linear barcode is SLEET-819, not this ticket.

**QA.** An in-repo decode of the Data Matrix PNG returns that same path. A below-minimum quiet zone is labeled not for print. A QR PNG of the same symbol still decodes to the same path.

### SLEET-802 · Who changed the destination
**Status:** Open

**Pain.** On a live pack or a national poster, the expensive failure is a destination that moved and nobody can say who moved it, or what it was. Quality, legal, and the agency then argue from memory.

**Now.** The current destination is stored. Edits leave no history.

**Done when.** A change of destination, status, expiry, scan cap, or route appends the actor's email, the time in UTC, and the previous value. The symbol page shows the latest 50. Older rows stay in the database. Scan rows are not rewritten. A password, a webhook secret, and an API key never appear in a history row.

**QA.** An editor changes the URL. The row shows that editor, the old URL, and the new one is what resolves. A viewer can read the list and cannot append to it. A password change adds no row that contains the password.

### SLEET-803 · A second person before the packs move
**Status:** Open

**Pain.** A junior login should not be able to point a million packs at a new URL the moment they press save. Regulated and brand-sensitive print expects the ink to stay and the new destination to go live only after someone else accepts it.

**Now.** An editor's change is immediate. Roles are owner, editor, and viewer.

**Done when.** An owner can require a second person for where a scan goes: destination, routes, and a scheduled next URL. Pause, archive, expiry, and the scan cap stay immediate. Until a different owner or editor accepts, scans still open the previous destination. The same person cannot accept their own change. One pending change per symbol. Rejecting it leaves the previous destination and records who rejected it. The history from SLEET-802 records who asked and who accepted.

**QA.** With the rule on, an editor's new URL does not resolve until a second person accepts. That editor's own accept is refused. Pause still resolves as paused without a second person. With the rule off, the URL changes immediately.

### SLEET-804 · Resolve to the operation, not one national page
**Status:** Open

**Pain.** A retail poster, a menu, and a distributor sheet fail when every scan lands on the same page. The operator needs the store that is open, the service that is on, or the market page. They do not need a phone GPS lock. A handset can forge that, and Sleet does not store it.

**Now.** Device URLs, market rules, and one scheduled next URL. A fence can be saved. It is not enforced, and it must not become access control.

**Done when.** A tracked link, smart link, place, video, or social symbol can hold up to 8 rules. A rule is a market, a device, or a clock window, plus a URL. The first matching rule wins. If none match, the fallback URL is used. The scan stores which rule won, and the symbol shows that for the selected window. Clock windows use UTC until SLEET-809 sets a workspace timezone, then that timezone. No handset coordinate is stored. The saved fence is still not enforced.

**QA.** Three rules, two of which could match. The earlier one wins, and the scan row names it. A scan that matches none uses the fallback. A ninth rule is refused. No latitude column is written.

### SLEET-805 · Whether the print run paid for itself
**Status:** Open

**Pain.** Marketing can see scans. Finance asks what the placement cost and what came back. A yield with no money on it does not decide the next print order. A cost that lives on a different screen from the scan count will not be used in the Monday meeting.

**Now.** A touchpoint can store a print quantity. Yield is uniques divided by that quantity. There is no cost and no return. Performance does not show yield next to scans.

**Done when.** An owner sets one currency code for the workspace, default USD. A drop stores an optional cost and an optional return in that currency, as whole minor units. Performance (SLEET-815) shows cost per unique scan for that placement in the selected window. Zero uniques shows the cost and "no scans", not a division by zero. A blank return stays blank. Sleet does not estimate revenue and does not convert currencies.

**QA.** Cost 1000 and 4 uniques shows 250. Cost 1000 and 0 uniques does not show a quotient. A viewer cannot edit the cost. An empty return renders as empty.

### SLEET-806 · The record in the system they already close the week in
**Status:** Open

**Pain.** A retailer or a CPG insight team will not live in a second dashboard. If the scan record cannot land where they already work, Sleet stays a side tool. The emailed summary (SLEET-817) is for a person. This ticket is for the warehouse.

**Now.** A CSV of scan rows, and the API. No scheduled push, and no stable column contract for a daily import.

**Done when.** An owner can set one HTTPS endpoint. The same cron sends yesterday's totals once, in UTC: symbol id, symbol name, day, scans, uniques, country. The columns stay in that order. The body is signed the same way as a webhook. A private address is refused, same rule as webhooks. One failed day retries on the next cron and does not send scan rows. Sending nothing does not block resolution.

**QA.** Two symbols and two countries produce one row per symbol per country. The same day is not sent twice. A link-local URL is refused. A signature check uses the frozen webhook method.

### SLEET-807 · Take one lot off the shelf
**Status:** Open

**Pain.** When a batch is wrong, that lot has to open a recall notice and the other lots have to stay on the product page. A marketing redirect that ignores lot and serial notifies the wrong packs, or none.

**Now.** A GS1-shaped path can carry a GTIN, a lot, and a serial, and can route by link type and market. There is no recall state. This does not make Sleet a certified resolver.

**Done when.** An owner can set a recall URL for one GTIN plus one exact lot. Scans of that lot open the recall URL and ignore market rules. Other lots of the same GTIN do not. An empty lot is not a recall of every lot. Clearing the recall restores the previous routes. The product copy still does not say certified.

**QA.** Lot A opens the recall URL. Lot B of the same GTIN opens its normal route. Clearing the recall sends lot A back to that route. A search of `src` still does not say certified.

### SLEET-808 · A chain of stores, not one poster
**Status:** Open

**Pain.** Forty stores cannot be read as forty unrelated symbols and a free-text tag. The question in the Monday meeting is which door, which window, which week. A city list is not a store.

**Now.** Campaigns and tags group symbols. Medium totals exist. There is no store, and no rollup of the symbols on that store. Location is a city the network sent, not a door the operator named.

**Done when.** An owner can name up to 200 stores. A symbol attaches to one store or to none. The store page is the four blocks from SLEET-815 for the symbols on that store, on the same window control as the rest of the studio. Deleting a store detaches its symbols and does not delete them. The city the network sent stays a separate line. It is not renamed into a store.

**QA.** Two stores, scans on one. That store's scan total is only its own symbols. After delete, the symbols still resolve and the store is gone. A city on a scan is unchanged.

### SLEET-809 · The menu changes with the service
**Status:** Open

**Pain.** A hotel or a restaurant reprints because breakfast, lunch, and the weekend are different destinations. The symbol is already on the table. The missing piece is the clock.

**Now.** One scheduled switch, then it fires and is gone. A campaign has a start and an end, not a repeating service.

**Done when.** The workspace has one IANA timezone, default UTC. A tracked link, smart link, place, video, or social symbol can list up to 14 dayparts: a weekday and a clock range, each with an https URL, plus one fallback URL. A range that ends earlier than it starts crosses midnight. Overlapping ranges are refused. Outside those hours the fallback is used. The slug does not change.

**QA.** A Tuesday 08:00–11:00 URL is served at 09:00 in that timezone and not at 12:00. A 22:00–02:00 range is served at 23:00 and at 01:00. An overlap is rejected. The slug is stable.

### SLEET-810 · A badge that still works when the room has no network
**Status:** Open

**Pain.** At a venue the network fails. A badge that only redirects is a blank phone. The organizer also wants a check-in once the network returns. One matrix cannot hold both a vCard and a tracked URL.

**Now.** A contact or a calendar entry can be static, so the phone opens it with no network. Nothing records a check-in against that badge. A tracked symbol needs the network.

**Done when.** A badge is a tracked contact symbol. Online, the page shows the contact and records a check-in. The press packet also includes the static vCard file from SLEET-604, labeled as the offline mark. Scanning that file does not write a scan. If the phone cannot reach Sleet, the tracked mark does not open, and the packet says so. An offline scan is not invented later.

**QA.** An online scan of the tracked path writes one check-in and still offers the vCard URL. Decoding the static file returns the vCard and writes no scan row. The packet names which file needs the network.

### SLEET-811 · The plate on the machine
**Status:** Open

**Pain.** A technician scans a serial plate and needs the current manual and the note for that unit. A URL that is the same for every machine opens a brochure.

**Now.** A GS1 serial can be part of the path. There is no asset, no manual, and no service note behind it.

**Done when.** A symbol can store one https manual URL and a note of at most 500 characters. Changing either does not change the slug or the serial path. The scan opens the current manual. There is no parts list, no work order, and no second asset on the same symbol.

**QA.** Edit the manual. The path is unchanged and the next resolve uses the new URL. A non-https manual is refused. A note of 501 characters is refused.

### SLEET-812 · A client library for the first integrator
**Status:** Open

**Pain.** The first engineering team will wrap the HTTP API themselves. Idempotency, the cursor, and the webhook signature are where that wrapper goes wrong. Each partner then ships a different bug.

**Now.** The HTTP API and `GET /api/v1`. No official client. The repo is TypeScript, so the first client is TypeScript. Another language waits until a second integrator asks.

**Done when.** A TypeScript client in this repo can create a symbol, list symbols, read scans, and verify a webhook. The scan payload includes `story` from SLEET-816. Errors match the index. It is not published to a package registry in this ticket.

**QA.** The client verifies the frozen vector from SLEET-302. A test doubles as the call against the documented create and scan routes. A wrong signature fails verification.

### SLEET-813 · The buyer's name on the scan, not Sleet's
**Status:** Open

**Pain.** A converter, an agency, or a retail group cannot put their customer's packs on a page that introduces another vendor. The buyer then sees a tool, not infrastructure they operate, and they will not standardize on it. This is the name on the scan page. The ink on the symbol is SLEET-818.

**Now.** A verified hostname changes the printed link. The scan page, the studio, and the mail still say Sleet.

**Done when.** An owner can set a display name of at most 60 characters and a mark, PNG or JPEG, at most 512 KB. The scan page, the password page, and the closed page use that name and mark. The mail subject and body use the name. The From address stays `SLEET_MAIL_FROM`. The name is text, not HTML. The printed host remains the verified hostname. The API host is unchanged.

**QA.** A name containing `<script` is shown as text. The scan page does not say Sleet when a name is set. Clearing the name returns the Sleet wording. The From address in the send call is still the configured mailbox.

### SLEET-814 · Many brands, one operator
**Status:** Open

**Pain.** A holding company or a converter runs many brands with the same people. A grant that swaps the person's whole studio for one workspace does not match how those teams are staffed.

**Now.** An invite shows that person one workspace instead of their own. There is no organization above the workspace.

**Done when.** An operator can hold up to 20 workspaces. Creating one does not move the symbols already in another. Switching is explicit. An invite to one workspace does not hide the others that person can already open. Erasing one workspace does not erase the rest and does not delete the auth user. Each workspace keeps its own brand (SLEET-818). Billing is out of this ticket.

**QA.** Two workspaces. A symbol created in the second is absent from the first. Revoking the invite to the second leaves the first readable. Erasing the second leaves the first and the user.

### SLEET-815 · One reading: performance, trend, place, engagement
**Status:** Done

**QA.** `reading.test.ts`. The workspace, the campaign, and the symbol render `ReadingBoard`.

**Pain.** A brand, a retailer, and an agency cannot run the Monday meeting from Sleet. The counts, the chart, the cities, and the closed visits sit in different tiles, and the campaign page does not match the workspace page. They leave and rebuild the week in a spreadsheet. That is how a symbol platform stays a side tool.

**Now.** The workspace overview labels performance, trend, location, and engagement, but they are not the same four blocks on a campaign or a symbol. Performance is four tiles (scans, uniques, live symbols, yield) plus a health row. Engagement rate is not a figure. A campaign has a chart, hours, and a place list, and no performance line that matches the workspace.

**Done when.** The workspace, each campaign, and each symbol open on the same four blocks, in that order, for the window already used in the studio. Performance is scans, unique visitors, engagement rate, and yield. Engagement rate is closed visits divided by scans. Closed visits are review, signup, and cart only. Zero scans says "No scans", not 0%. Yield appears only when pieces were distributed. Trend is the daily series and the hours 0–23 in UTC. Location is the places the network sent, plus the count with no place. Engagement is those closed kinds and the device mix. Existing API fields stay. No new personal data, and no map pin.

**QA.** A window with 10 scans and 2 signups shows 20% on the workspace, the campaign, and the symbol. A window with no scans shows "No scans" in all three. A scan with no city increments the unplaced count. The hour buckets still match SLEET-701.

### SLEET-816 · Every scan says when, where, and how
**Status:** Done

**QA.** `brief.test.ts` and `report.test.ts`. The scan API adds `story` and keeps the columns.

**Pain.** A row of codes does not answer the question a store manager or a pack owner asks: when did this happen, where, and what did the phone do. If that sentence exists on one screen only, the export and the partner API still make every team invent a different reading. The stories then disagree.

**Now.** The workspace overview and the symbol page show one sentence built from the time (UTC), the place or "the network did not send a place", first or return visit, device, outcome, and route. The campaign page does not. The CSV and `GET /api/v1/codes/:id/scans` return columns and no sentence.

**Done when.** That same function is the scan row on the workspace, the symbol, and the campaign. The scan CSV adds `story` as the first column and keeps the existing columns. The scan API adds `story` and does not remove fields. The sentence is English and UTC so a file is stable. Partners treat the columns as the source of truth, not the sentence. The sentence never includes a network address, a fingerprint, or a handset coordinate. A missing place stays a missing place.

**QA.** One scan produces the same sentence in the studio, the CSV's first cell, and `story` on the API. The CSV still has city, device, and outcome. The sentence does not contain the fingerprint. A scan with no city says the network did not send a place.

### SLEET-817 · A daily brief, and a weekly brief on the day they choose
**Status:** Done

**QA.** `brief.test.ts` covers the weekday gate and the four lines. The owner control is on the studio overview. A failed send releases the claim.

**Pain.** The person who paid for the print is not in the studio every morning, and their week does not start on Monday. A retailer closes on Sunday. An agency reports on Friday. A hotel reads yesterday before the next service. A mail that only arrives on Monday, and only as "12 scans", is late and too thin. They forward it and the argument starts, or they wait a week for a number they needed that morning.

**Now.** An owner can opt into one weekly letter. It is locked to Monday UTC. There is no daily letter and no choice of weekday. The letter is scans, unique visitors, a percent against the prior week, the leading symbol by lifetime scans, the leading place, a closed count, and how many symbols need a decision. It is not four lines. It does not use the engagement rate. It does not send when mail is unconfigured, and an empty studio is skipped. It is not a list of visits.

**Done when.** The owner, and only the owner, can turn a daily letter on, a weekly letter on, or both. The letter goes to that owner's email. The daily letter is the previous UTC day and is sent once. The weekly letter is the seven UTC days ending on the weekday the owner set. The default weekday is Monday. Any weekday is allowed. If today is Wednesday and they choose Thursday, the next weekly letter is Thursday. If they choose Tuesday, it is the following Tuesday, not immediately. Choosing a new day does not wait for a Monday. Both letters use the four lines from SLEET-815. Each names the workspace and the window and includes one link to the studio. Neither lists visits or scan sentences. Turning one off stops that letter only. A failed send is released and retried on a later cron. An empty studio is marked sent for that period and is not mailed. Nothing is sent when mail is not configured, and the control says so. The cron still drains webhooks if mail fails.

**QA.** Daily on and weekly off sends one day letter and no week letter. Switching the weekday from Monday to Friday on a Tuesday does not send on Wednesday. Two cron runs on the same send day produce one letter. A refused send is attempted again on the next run. A viewer cannot change the setting.

### SLEET-818 · Every symbol wears the workspace brand
**Status:** Done

**QA.** A default new symbol copies the stored brand. Apply skips archived rows. A low-contrast brand is refused. The public maker is unchanged.

**Pain.** A poster, a carton, and a menu from the same brand get styled one at a time. The set drifts. A new symbol starts as Sleet's default ink, and a junior ships that. The buyer asked for their colors and their mark on everything that leaves the building, not a design panel they might open.

**Now.** The brand step on a saved symbol, and the public maker, can set colors, module shape, eyes, frame, and banner text. A saved symbol can also carry a center mark. Nothing stores a workspace brand. A new symbol starts from the Sleet default. There is no way to put one brand onto the symbols already in the workspace.

**Done when.** An owner stores one brand on the workspace: colors, module shape, eyes, frame, banner text, and an optional mark. The same contrast rule and the same mark limits as a symbol apply. A new symbol in that workspace starts as a copy of the brand. Changing the brand later does not change symbols already saved. A separate action applies the brand to every symbol that is not archived, and does not change the slug, the destination, or a quiet zone. If the brand fails contrast, nothing is applied. The public maker stays on the Sleet default and never receives the private mark.

**QA.** A new symbol uses the stored colors before anyone opens the brand step. An archived symbol is unchanged after apply. A low-contrast brand is refused and existing files stay as they were. The signed-out maker still uses the default colors.

### SLEET-819 · A barcode is a symbol, not a side file
**Status:** Open

**Pain.** A warehouse, a lab, and a factory line read linear barcodes with the guns they already own. A QR code is a second mark, a second printer setting, and often a second vendor. The brand then has a tracked QR in Sleet and a dumb barcode in a label tool, and the two drift. The scan record never sees the gun.

**Now.** Every symbol is a QR code. There is no barcode mark. EAN-13 and UPC-A are not in the product. They stay out: a till reads them as a price code and does not open a destination, so they cannot be a Sleet scan.

**Done when.** A symbol has one mark, `qr` or `code128`, stored on the row and defaulting to `qr`. Code 128 encodes the same string the QR encodes: the tracked path, or the static payload when the symbol is not tracked. The studio and the public maker choose the mark. The API accepts `mark` on create and update. Changing the mark does not change the slug, the destination, the campaign, or the scan rows. PNG and SVG both download. Bars use the foreground color and gaps use the background. The contrast rule still applies. Eyes, module shape, a center logo, and the QR frame are QR-only and are not drawn on a barcode. The quiet zone is ten modules on each side. Under that, the file is labeled not for print and still downloads. An existing symbol stays a QR code until someone changes the mark.

**QA.** An in-repo decode of a Code 128 PNG returns the same string as the QR PNG of that symbol. A low-contrast pair is refused. A symbol created before this column exists still downloads as a QR code. A tracked barcode and a tracked QR of the same symbol share one scan record.

## Out of scope

- Webhook secrets are already encrypted at rest. Do not store a second copy in the clear.
- A geofence vendor or attested location
- Rewriting lifetime `scan_count` when rows age out
- Argon2. Legacy hashes still verify, and a successful password upgrades the stored hash
- A map of where the person was standing. QR Media asks for device location services. Sleet keeps the city the edge sends, and does not store a point from the handset.
- Handset brand (HTC, Nokia, BlackBerry). Device class and OS are already stored. A model string is a weak guess and identifies the person more.
- JPG and GIF downloads. They damage modules. PNG, SVG, and PDF stay the print files.
- PayPal signup, monthly packages, and invoices
- meCard as its own type. The contact file is already a vCard the phone can open.

## Still open

| ID | Who closes it |
|---|---|
| SLEET-113 | Someone with a printed symbol and a phone |
| SLEET-404 | GS1 conformance programme |
| SLEET-502 | Whoever fills the production env sheet |
| SLEET-801 | Data Matrix on a pack |
| SLEET-802 | Edit history on a symbol |
| SLEET-803 | Second person before a destination goes live |
| SLEET-804 | More than one timed route, still no GPS lock |
| SLEET-805 | Cost on a drop |
| SLEET-806 | Daily totals pushed out |
| SLEET-807 | Recall one lot |
| SLEET-808 | Store rollup |
| SLEET-809 | Dayparts |
| SLEET-810 | Offline badge plus an online check-in |
| SLEET-811 | Asset behind a serial plate |
| SLEET-812 | First official API client |
| SLEET-813 | Workspace name and mark on the scan page |
| SLEET-814 | More than one workspace for one operator |
| SLEET-819 | Code 128 as a mark of the same symbol |
