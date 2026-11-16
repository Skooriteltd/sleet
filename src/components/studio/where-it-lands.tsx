import { useMemo, useState } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import { GS1_LINK_TYPES } from "@/lib/sleet/gs1";
import { closeSnippet, type CodeRow } from "@/lib/sleet/model";
import { httpRedirect } from "@/lib/sleet/rules";

const DEVICES = [
  { id: "ios", label: "iPhone", ua: { os: "iOS", device: "mobile" } },
  { id: "android", label: "Android", ua: { os: "Android", device: "mobile" } },
  { id: "desktop", label: "Desktop", ua: { os: "macOS", device: "desktop" } },
] as const;

const CLOSE_KINDS = [
  { id: "add_to_cart", label: "Add to cart" },
  { id: "signup", label: "Signup" },
  { id: "review", label: "Review" },
] as const;

export function WhereItLands({ code, origin }: { code: CodeRow; origin: string }) {
  const [device, setDevice] = useState<(typeof DEVICES)[number]["id"]>("ios");
  const [lang, setLang] = useState("");
  const [region, setRegion] = useState("");
  const [linkType, setLinkType] = useState("gs1:pip");
  const [closeKind, setCloseKind] = useState<(typeof CLOSE_KINDS)[number]["id"]>("add_to_cart");
  const [copied, setCopied] = useState(false);
  const ua = DEVICES.find((item) => item.id === device)?.ua ?? DEVICES[0].ua;
  const dest = useMemo(() => {
    const market = code.tracked
      ? { lang: lang.trim().toLowerCase(), region: region.trim().toUpperCase(), linkType: code.kind === "gs1" ? linkType : "" }
      : undefined;
    return httpRedirect(code, ua, { source: code.utmSource, medium: code.utmMedium, campaign: code.utmCampaign }, market);
  }, [code, ua, lang, region, linkType]);
  const snippet = origin ? closeSnippet(origin, closeKind) : "";

  return (
    <section className="border border-line bg-surface p-4 md:p-6">
      <h2 className="font-medium">Where a scan lands</h2>
      <p className="mt-1 max-w-2xl text-xs text-muted">
        A device-specific URL still beats a market. Country beats language. The live redirect also adds <span className="font-mono">sleet_scan</span> so the page can close the visit.
      </p>
      <div className="mt-4 flex flex-wrap gap-1">
        {DEVICES.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setDevice(item.id)}
            className={device === item.id ? "h-11 rounded-md bg-ink px-3 text-sm text-paper" : "h-11 rounded-md px-3 text-sm text-ink-soft"}
          >
            {item.label}
          </button>
        ))}
      </div>
      {code.tracked ? (
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <Field label="Language" hint="Two letters, or blank.">
            <Input value={lang} maxLength={2} onChange={(e) => setLang(e.target.value.toLowerCase())} placeholder="fr" />
          </Field>
          <Field label="Country" hint="Two letters. The IP is not stored.">
            <Input value={region} maxLength={2} onChange={(e) => setRegion(e.target.value.toUpperCase())} placeholder="FR" />
          </Field>
          {code.kind === "gs1" ? (
            <Field label="Link type">
              <Select value={linkType} onChange={(e) => setLinkType(e.target.value)}>
                {GS1_LINK_TYPES.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </Select>
            </Field>
          ) : null}
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">This symbol is static, so language and country are not consulted.</p>
      )}
      <p className="mt-4 break-all font-mono text-sm">{dest ?? "No page for that scan."}</p>
      {code.tracked && snippet ? (
        <div className="mt-6 border-t border-line pt-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Field label="Close the visit">
              <Select value={closeKind} onChange={(e) => setCloseKind(e.target.value as (typeof CLOSE_KINDS)[number]["id"])}>
                {CLOSE_KINDS.map((item) => (
                  <option key={item.id} value={item.id}>{item.label}</option>
                ))}
              </Select>
            </Field>
            <Button
              tone="ghost"
              onClick={() => {
                void navigator.clipboard.writeText(snippet);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy snippet"}
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted">Paste this on the destination. It reads the token from the query string. One outcome per scan.</p>
          <pre className="mt-3 overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{snippet}</pre>
        </div>
      ) : null}
    </section>
  );
}
