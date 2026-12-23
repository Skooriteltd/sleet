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

Signature is HMAC-SHA256 over `timestamp + "." + raw body`. Headers are `x-sleet-timestamp` and `x-sleet-signature: sha256=<hex>`. List endpoints show the first 10 characters of the secret. The full secret is returned once at create. Secrets are not encrypted at rest.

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

`vercel.json` calls `/api/cron/webhooks` every 5 minutes. The handler drains webhook jobs and runs the retention, idempotency, and rate-bucket purge.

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

## Out of scope

- Encrypting webhook secrets at rest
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
