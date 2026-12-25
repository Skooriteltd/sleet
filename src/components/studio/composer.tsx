import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { QrSheet } from "@/components/studio/qr-sheet";
import {
  ContactFields,
  EmailFields,
  EventFields,
  Gs1Fields,
  LinkFields,
  MarketFields,
  OfferFields,
  PhoneFields,
  PlaceFields,
  SmartFields,
  SmsFields,
  SocialFields,
  TextFields,
  VideoFields,
  WifiFields,
} from "@/components/studio/payload-forms";
import { createCode, fetchCampaigns, fetchSettings, fetchTouchpoints, updateCode } from "@/lib/sleet/fns";
import { studioPress } from "@/lib/sleet/hosts";
import {
  KIND_LABEL,
  PALETTES,
  colorsContrast,
  defaultDesign,
  defaultTracked,
  emptyPayload,
  fromLocalInput,
  mustTrack,
  nativeContent,
  randomSlug,
  symbolPath,
  toLocalInput,
  type CodeInput,
  type CodePayload,
  type CodeRow,
  type Design,
  type EyeStyle,
  type FrameStyle,
  type Kind,
  type LogoShape,
  type ModuleStyle,
} from "@/lib/sleet/model";

function toInput(code: CodeRow): CodeInput {
  return {
    name: code.name,
    kind: code.kind,
    tracked: code.tracked,
    slug: code.slug,
    touchpointId: code.touchpointId,
    campaignId: code.campaignId,
    payload: code.payload,
    design: code.design,
    iosUrl: code.iosUrl,
    androidUrl: code.androidUrl,
    desktopUrl: code.desktopUrl,
    utmSource: code.utmSource,
    utmMedium: code.utmMedium,
    utmCampaign: code.utmCampaign,
    expiresAt: code.expiresAt,
    activeFrom: code.activeFrom,
    scanLimit: code.scanLimit,
    expiredMessage: code.expiredMessage,
    tags: code.tags,
    passwordAction: "keep",
    password: "",
    gtin: code.gtin,
    gs1Lot: code.gs1Lot,
    gs1Serial: code.gs1Serial,
    routes: code.routes,
    fenceLat: code.fenceLat,
    fenceLng: code.fenceLng,
    fenceRadiusM: code.fenceRadiusM,
    nextUrl: code.nextUrl,
    switchAt: code.switchAt,
  };
}

function blank(kind: Kind): CodeInput {
  return {
    name: "",
    kind,
    tracked: mustTrack(kind) ? true : defaultTracked(kind),
    slug: "",
    touchpointId: null,
    campaignId: null,
    payload: emptyPayload(),
    design: defaultDesign(),
    iosUrl: "",
    androidUrl: "",
    desktopUrl: "",
    utmSource: "",
    utmMedium: "",
    utmCampaign: "",
    expiresAt: null,
    activeFrom: null,
    scanLimit: null,
    expiredMessage: "",
    tags: "",
    passwordAction: "keep",
    password: "",
    gtin: "",
    gs1Lot: "",
    gs1Serial: "",
    routes: kind === "gs1" ? [{ lang: "", region: "", url: "", linkType: "gs1:pip" }] : [],
    fenceLat: null,
    fenceLng: null,
    fenceRadiusM: null,
    nextUrl: "",
    switchAt: null,
  };
}

export function Composer({ initial, kind }: { initial?: CodeRow; kind?: Kind }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const touchpoints = useQuery({ queryKey: ["touchpoints"], queryFn: () => fetchTouchpoints() });
  const campaigns = useQuery({ queryKey: ["campaigns"], queryFn: () => fetchCampaigns() });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const [draftSlug] = useState(() => initial?.slug || randomSlug());
  const [input, setInput] = useState<CodeInput>(() => (initial ? toInput(initial) : blank(kind ?? "link")));
  const [passwordMode, setPasswordMode] = useState<"keep" | "set" | "clear">(initial?.hasPassword ? "keep" : "set");
  const [error, setError] = useState("");
  const [logoError, setLogoError] = useState("");
  const [pending, setPending] = useState(false);
  const [short, setShort] = useState("");
  const [step, setStep] = useState<"content" | "ink" | "distribution">("content");
  const branded = useRef(false);
  useEffect(() => {
    if (branded.current || initial || !settings.data?.brand) return;
    branded.current = true;
    setInput((current) => ({ ...current, design: { ...settings.data.brand!, margin: current.design.margin } }));
  }, [initial, settings.data?.brand]);

  const slug = input.slug.trim() || draftSlug;
  const press = studioPress(settings.data);
  const verified = press.host;
  const printed = symbolPath({ kind: input.kind, slug, gtin: input.gtin, gs1Lot: input.gs1Lot, gs1Serial: input.gs1Serial });
  useEffect(() => {
    setShort(`${verified}${printed}`);
  }, [printed, verified]);

  const symbol = useMemo(() => {
    const utm = { source: input.utmSource, medium: input.utmMedium, campaign: input.utmCampaign };
    if (input.tracked) return short || "sleet";
    return nativeContent(input.kind, input.payload, utm);
  }, [input, short]);

  function patch(partial: Partial<CodeInput>) {
    setInput((current) => ({ ...current, ...partial }));
  }
  function patchPayload(partial: Partial<CodePayload>) {
    setInput((current) => ({ ...current, payload: { ...current.payload, ...partial } }));
  }
  function patchDesign(partial: Partial<Design>) {
    setInput((current) => ({ ...current, design: { ...current.design, ...partial } }));
  }

  async function onLogo(file: File | undefined) {
    setLogoError("");
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setLogoError("Use a PNG or JPEG.");
      return;
    }
    const data = await fileToLogo(file);
    if (!data) {
      setLogoError("That image is too large after resizing.");
      return;
    }
    patchDesign({ logo: data, ecc: "H" });
  }

  async function onSubmit() {
    setPending(true);
    setError("");
    if (!colorsContrast(input.design.fg, input.design.bg) || !colorsContrast(input.design.eye, input.design.bg)) {
      setPending(false);
      setError("Foreground and background are too close to print.");
      return;
    }
    const payload: CodeInput = {
      ...input,
      slug: input.slug.trim() || (initial ? initial.slug : draftSlug),
      passwordAction: input.tracked ? (initial ? passwordMode : input.password.trim() ? "set" : "keep") : "clear",
      password: passwordMode === "set" || !initial ? input.password : "",
      fenceLat: null,
      fenceLng: null,
      fenceRadiusM: null,
      gtin: input.kind === "gs1" ? input.gtin.trim() : "",
      gs1Lot: input.kind === "gs1" ? input.gs1Lot.trim() : "",
      gs1Serial: input.kind === "gs1" ? input.gs1Serial.trim() : "",
      routes: input.routes.filter((rule) => rule.url.trim()).map((rule) => ({
        ...rule,
        url: rule.url.trim(),
        lang: rule.lang.trim().toLowerCase(),
        region: rule.region.trim().toUpperCase(),
        linkType: input.kind === "gs1" ? rule.linkType : "",
      })),
    };
    const result = initial ? await updateCode({ data: { id: initial.id, code: payload } }) : await createCode({ data: payload });
    setPending(false);
    if (!("code" in result)) {
      setError(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["codes"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
    await queryClient.invalidateQueries({ queryKey: ["code", result.code.id] });
    void navigate({ to: "/app/codes/$codeId", params: { codeId: result.code.id } });
  }

  const rulesLocked = !input.tracked;
  const canSwitch = input.tracked && (input.kind === "link" || input.kind === "smart" || input.kind === "place" || input.kind === "video" || input.kind === "social");
  const showCampaign = input.kind === "link" || input.kind === "smart" || input.kind === "gs1" || input.kind === "place" || input.kind === "video" || input.kind === "social";
  const contrastOk = colorsContrast(input.design.fg, input.design.bg) && colorsContrast(input.design.eye, input.design.bg);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-8">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ["content", "Content"],
              ["ink", "Brand"],
              ["distribution", "Distribution"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStep(id)}
              className={step === id ? "h-11 rounded-md bg-ink px-3 text-sm text-paper" : "h-11 rounded-md px-3 text-sm text-ink-soft"}
            >
              {label}
            </button>
          ))}
        </div>

        {step === "content" ? (
          <section className="space-y-4">
            <h2 className="font-display text-2xl">{KIND_LABEL[input.kind]}</h2>
            <p className="text-sm text-muted">This form only asks for what a {KIND_LABEL[input.kind].toLowerCase()} needs. Other types use a different one.</p>
            <Field label="Name" hint="Shown in the studio and on scan pages.">
              <Input value={input.name} onChange={(e) => patch({ name: e.target.value })} placeholder="Spring carton" />
            </Field>
            {input.kind === "link" ? (
              <LinkFields payload={input.payload} onChange={patchPayload} iosUrl={input.iosUrl} androidUrl={input.androidUrl} desktopUrl={input.desktopUrl} onDevice={patch} />
            ) : null}
            {input.kind === "video" ? <VideoFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "social" ? <SocialFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "place" ? <PlaceFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "offer" ? <OfferFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "smart" ? (
              <SmartFields payload={input.payload} onChange={patchPayload} iosUrl={input.iosUrl} androidUrl={input.androidUrl} desktopUrl={input.desktopUrl} onDevice={patch} />
            ) : null}
            {input.kind === "gs1" ? (
              <Gs1Fields
                gtin={input.gtin}
                lot={input.gs1Lot}
                serial={input.gs1Serial}
                routes={input.routes}
                onIdentity={patch}
                onRoutes={(routes) => patch({ routes })}
              />
            ) : null}
            {input.kind === "vcard" ? <ContactFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "wifi" ? <WifiFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "sms" ? <SmsFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "email" ? <EmailFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "phone" ? <PhoneFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "text" ? <TextFields payload={input.payload} onChange={patchPayload} /> : null}
            {input.kind === "event" ? <EventFields payload={input.payload} onChange={patchPayload} /> : null}
          </section>
        ) : null}

        {step === "ink" ? (
          <section className="space-y-4">
            <h2 className="font-display text-2xl">Brand</h2>
            <p className="text-sm text-muted">Colors, shape, frame, and a center mark are written into the file. Every symbol can carry them.</p>
            <div className="flex flex-wrap gap-2">
              {PALETTES.map((palette) => (
                <button
                  key={palette.id}
                  type="button"
                  aria-pressed={input.design.fg === palette.fg && input.design.bg === palette.bg}
                  onClick={() => patchDesign({ fg: palette.fg, bg: palette.bg, eye: palette.fg })}
                  className="h-11 rounded-md border border-line bg-surface px-3 text-sm"
                >
                  <span className="mr-2 inline-block h-3 w-3 align-middle" style={{ background: palette.fg, boxShadow: `inset 0 0 0 4px ${palette.bg}` }} />
                  {palette.name}
                </button>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Modules"><Input type="color" value={input.design.fg} onChange={(e) => patchDesign({ fg: e.target.value })} /></Field>
              <Field label="Eyes"><Input type="color" value={input.design.eye} onChange={(e) => patchDesign({ eye: e.target.value })} /></Field>
              <Field label="Background"><Input type="color" value={input.design.bg} onChange={(e) => patchDesign({ bg: e.target.value })} /></Field>
            </div>
            {contrastOk ? null : <p className="text-sm text-copper">Those colors are too close. Save will not keep this pair.</p>}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Body">
                <Select value={input.design.modules} onChange={(e) => patchDesign({ modules: e.target.value as ModuleStyle })}>
                  <option value="square">Square</option>
                  <option value="rounded">Rounded</option>
                  <option value="dot">Dots</option>
                  <option value="diamond">Diamond</option>
                </Select>
              </Field>
              <Field label="Eyes">
                <Select value={input.design.eyes} onChange={(e) => patchDesign({ eyes: e.target.value as EyeStyle })}>
                  <option value="square">Square</option>
                  <option value="rounded">Rounded</option>
                  <option value="circle">Circle</option>
                </Select>
              </Field>
              <Field label="Frame">
                <Select value={input.design.frame} onChange={(e) => patchDesign({ frame: e.target.value as FrameStyle })}>
                  <option value="banner">Banner</option>
                  <option value="plate">Plate</option>
                  <option value="none">None</option>
                </Select>
              </Field>
              <Field label="Banner text">
                <Input value={input.design.label} disabled={input.design.frame !== "banner"} onChange={(e) => patchDesign({ label: e.target.value })} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Center mark" hint="PNG or JPEG. Error correction rises to H.">
                <Input type="file" accept="image/png,image/jpeg" onChange={(e) => void onLogo(e.target.files?.[0])} />
              </Field>
              <Field label="Mark shape">
                <Select value={input.design.logoShape} onChange={(e) => patchDesign({ logoShape: e.target.value as LogoShape })}>
                  <option value="square">Square</option>
                  <option value="circle">Circle</option>
                </Select>
              </Field>
              <Field label="Quiet zone" hint={input.design.margin < 4 ? "Under 4 modules is not for print." : "4 modules is the press default."}>
                <Select value={String(input.design.margin)} onChange={(e) => patchDesign({ margin: Number(e.target.value) })}>
                  <option value="4">4 modules — press default</option>
                  <option value="2">2 modules — not for print</option>
                  <option value="1">1 module — not for print</option>
                </Select>
              </Field>
            </div>
            {input.design.logo ? <Button tone="ghost" onClick={() => patchDesign({ logo: "" })}>Remove center mark</Button> : null}
            {logoError ? <p className="text-sm text-danger">{logoError}</p> : null}
            <Field label="Error correction" hint={input.design.logo ? "A center mark forces H so the symbol still scans." : "Raise this for worn or distant print."}>
              <Select
                value={input.design.logo ? "H" : input.design.ecc}
                disabled={Boolean(input.design.logo)}
                onChange={(e) => patchDesign({ ecc: e.target.value as Design["ecc"] })}
              >
                <option value="L">L — small</option>
                <option value="M">M — balanced</option>
                <option value="Q">Q — print wear</option>
                <option value="H">H — damaged stock</option>
              </Select>
            </Field>
          </section>
        ) : null}

        {step === "distribution" ? (
          <div className="space-y-8">
            <section className="space-y-4">
              <h2 className="font-display text-2xl">How it is printed</h2>
              {mustTrack(input.kind) ? (
                <p className="text-sm text-muted">
                  {input.kind === "smart"
                    ? "Smart links are always tracked. Routing happens when someone scans, not in the ink."
                    : input.kind === "gs1"
                      ? "A Digital Link is always tracked. The pack stays. The product page, the instructions, and the passport can change."
                      : "This type stays tracked. The printed path stays. The page it opens can change."}
                </p>
              ) : (
                <label className="flex items-start gap-3 text-sm">
                  <input type="checkbox" className="mt-1 h-4 w-4" checked={input.tracked} onChange={(e) => patch({ tracked: e.target.checked })} />
                  <span>
                    <span className="font-medium">Track scans</span>
                    <span className="mt-1 block text-muted">
                      On: the symbol encodes a short link. Off: these {KIND_LABEL[input.kind].toLowerCase()} details are baked into the ink.
                    </span>
                  </span>
                </label>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Slug" hint={input.kind === "gs1" ? "Studio identifier. The printed path is the GTIN, not this slug." : input.tracked ? "Leave blank to keep the generated one." : "Unused on a static symbol."}>
                  <Input disabled={!input.tracked} value={input.slug} placeholder={draftSlug} onChange={(e) => patch({ slug: e.target.value.toLowerCase() })} />
                </Field>
                <Field label="Touchpoint">
                  <Select value={input.touchpointId ?? ""} onChange={(e) => patch({ touchpointId: e.target.value || null })}>
                    <option value="">None — digital only</option>
                    {(touchpoints.data ?? []).map((tp) => (
                      <option key={tp.id} value={tp.id}>{tp.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Campaign" hint="Optional. Members inherit its active state and dates. The symbol is not reprinted.">
                  <Select value={input.campaignId ?? ""} onChange={(e) => patch({ campaignId: e.target.value || null })}>
                    <option value="">None</option>
                    {(campaigns.data ?? []).map((row) => (
                      <option key={row.id} value={row.id}>{row.name}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <Field label="Tags" hint="Comma separated.">
                <Input value={input.tags} onChange={(e) => patch({ tags: e.target.value })} placeholder="spring, carton" />
              </Field>
            </section>
            {showCampaign ? (
              <section className="space-y-4">
                <h2 className="font-display text-2xl">Campaign tags</h2>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label="UTM source"><Input value={input.utmSource} onChange={(e) => patch({ utmSource: e.target.value })} placeholder="print" /></Field>
                  <Field label="UTM medium"><Input value={input.utmMedium} onChange={(e) => patch({ utmMedium: e.target.value })} placeholder="packaging" /></Field>
                  <Field label="UTM campaign"><Input value={input.utmCampaign} onChange={(e) => patch({ utmCampaign: e.target.value })} placeholder="spring" /></Field>
                </div>
                <p className="text-sm text-muted">
                  {rulesLocked ? "Written into the static URL. A later change means a reprint." : "Appended at scan time, so the print can stay."}
                </p>
              </section>
            ) : null}
            {input.tracked && (input.kind === "link" || input.kind === "smart") ? (
              <MarketFields routes={input.routes} onChange={(routes) => patch({ routes })} />
            ) : null}
            <section className="space-y-4">
              <h2 className="font-display text-2xl">Rules</h2>
              {rulesLocked ? (
                <p className="text-sm text-muted">Expiry, caps, and passwords live on the short link. A static {KIND_LABEL[input.kind].toLowerCase()} is just ink.</p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Goes live">
                    <Input type="datetime-local" value={toLocalInput(input.activeFrom)} onChange={(e) => patch({ activeFrom: fromLocalInput(e.target.value) })} />
                  </Field>
                  <Field label="Expires">
                    <Input type="datetime-local" value={toLocalInput(input.expiresAt)} onChange={(e) => patch({ expiresAt: fromLocalInput(e.target.value) })} />
                  </Field>
                  <Field label="Scan cap" hint="Blank means unlimited. Denied visits do not count.">
                    <Input inputMode="numeric" value={input.scanLimit ?? ""} onChange={(e) => patch({ scanLimit: e.target.value ? Number(e.target.value) : null })} placeholder="5000" />
                  </Field>
                  <Field label="Password" hint={initial?.hasPassword ? "Currently protected." : "Optional. At least 8 characters."}>
                    {initial?.hasPassword ? (
                      <Select value={passwordMode} onChange={(e) => setPasswordMode(e.target.value as "keep" | "set" | "clear")}>
                        <option value="keep">Keep current password</option>
                        <option value="set">Replace password</option>
                        <option value="clear">Remove password</option>
                      </Select>
                    ) : (
                      <Input type="password" value={input.password} onChange={(e) => patch({ password: e.target.value })} placeholder="At least 8 characters" minLength={8} />
                    )}
                  </Field>
                  {passwordMode === "set" && initial?.hasPassword ? (
                    <Field label="New password">
                      <Input type="password" value={input.password} onChange={(e) => patch({ password: e.target.value })} placeholder="At least 8 characters" minLength={8} />
                    </Field>
                  ) : null}
                  <Field label="Expired message">
                    <Textarea value={input.expiredMessage} onChange={(e) => patch({ expiredMessage: e.target.value })} />
                  </Field>
                  <p className="text-sm text-ink-soft md:col-span-2">A phone location is not a lock. Sleet does not ask for one, and it does not open or close the link because of it. Country routing still uses the network.</p>
                  {canSwitch ? (
                    initial?.nextUrl ? (
                      <div className="sm:col-span-2">
                        <p className="text-sm">Next destination: <span className="break-all font-mono text-xs">{initial.nextUrl}</span></p>
                        <p className="mt-1 text-xs text-muted">{initial.switchAt ? `Switches at ${new Date(initial.switchAt).toLocaleString()}.` : "Waiting for a time."} The printed path stays. Clear this before choosing another.</p>
                        {input.nextUrl ? (
                          <Button type="button" tone="quiet" className="mt-3" onClick={() => patch({ nextUrl: "", switchAt: null })}>Clear switch</Button>
                        ) : (
                          <p className="mt-3 text-sm text-muted">This switch will be cleared when you save.</p>
                        )}
                      </div>
                    ) : (
                      <>
                        <Field label="Next destination" hint="Optional. One URL, then it becomes current. Not a second schedule.">
                          <Input value={input.nextUrl ?? ""} onChange={(e) => patch({ nextUrl: e.target.value })} placeholder="https://brand.example/next" />
                        </Field>
                        <Field label="Switch at" hint="UTC on the server. Blank unless a next destination is set.">
                          <Input type="datetime-local" value={toLocalInput(input.switchAt ?? null)} onChange={(e) => patch({ switchAt: fromLocalInput(e.target.value) })} />
                        </Field>
                      </>
                    )
                  ) : null}
                </div>
              )}
            </section>
          </div>
        ) : null}

        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button onClick={() => void onSubmit()} disabled={pending}>
          {pending ? "Saving…" : initial ? "Save changes" : `Create ${KIND_LABEL[input.kind].toLowerCase()}`}
        </Button>
      </div>
      <aside className="order-first lg:sticky lg:top-6 lg:order-none">
        <QrSheet value={symbol} design={input.design} filename={slug || "sleet"} downloads={!input.tracked || Boolean(verified)} />
        <p className="mt-3 break-all font-mono text-xs text-muted">{input.tracked ? short || "Preparing short link…" : "Static payload — not a short link."}</p>
        <p className="mt-2 text-xs text-muted">
          {press.domainStatus === "verified" ? "Printed symbols use your hostname." : "Printed symbols use a Sleet hostname. A custom hostname can replace it later."}
        </p>
      </aside>
    </div>
  );
}

async function fileToLogo(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 128);
  const scale = Math.min(128 / bitmap.width, 128 / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (128 - w) / 2, (128 - h) / 2, w, h);
  const url = canvas.toDataURL("image/png");
  return url.length <= 120_000 ? url : null;
}

