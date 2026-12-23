import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { GS1_LINK_TYPES } from "@/lib/sleet/gs1";
import type { MarketRule } from "@/lib/sleet/market";
import type { CodePayload } from "@/lib/sleet/model";

export function VideoFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <Field label="YouTube URL" hint="https://youtube.com, m.youtube.com, youtu.be, or youtube-nocookie.com. The printed path stays.">
      <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://www.youtube.com/watch?v=" />
    </Field>
  );
}

export function SocialFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <Field label="Profile URL" hint="https Facebook or X. The printed path stays. The profile can change.">
      <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://x.com/" />
    </Field>
  );
}

export function PlaceFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4">
      <Field label="Place name"><Input value={payload.placeName} onChange={(e) => onChange({ placeName: e.target.value })} placeholder="Harbor shop" /></Field>
      <Field label="Address"><Input value={payload.address} onChange={(e) => onChange({ address: e.target.value })} placeholder="12 Market Street" /></Field>
      <Field label="Maps link" hint="https only. A tracked scan is recorded, then the phone opens this link.">
        <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://maps.google.com/" />
      </Field>
    </div>
  );
}

export function OfferFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4">
      <Field label="Title"><Input value={payload.offerTitle} onChange={(e) => onChange({ offerTitle: e.target.value })} placeholder="Spring 10%" /></Field>
      <Field label="Coupon or voucher" hint="Shown on the phone. Editing this does not change a tracked symbol.">
        <Input value={payload.offerCode} onChange={(e) => onChange({ offerCode: e.target.value })} placeholder="SPRING10" className="font-mono" />
      </Field>
      <Field label="Page, optional" hint="https only.">
        <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://" />
      </Field>
      <Field label="Note, optional"><Textarea value={payload.offerNote} onChange={(e) => onChange({ offerNote: e.target.value })} /></Field>
    </div>
  );
}

export function LinkFields({
  payload,
  onChange,
  iosUrl,
  androidUrl,
  desktopUrl,
  onDevice,
}: {
  payload: CodePayload;
  onChange: (partial: Partial<CodePayload>) => void;
  iosUrl: string;
  androidUrl: string;
  desktopUrl: string;
  onDevice: (partial: { iosUrl?: string; androidUrl?: string; desktopUrl?: string }) => void;
}) {
  return (
    <div className="grid gap-4">
      <Field label="Destination" hint="http or https. A tracked destination can change after the symbol is printed.">
        <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="iOS, optional" hint="Tracked symbols only."><Input value={iosUrl} onChange={(e) => onDevice({ iosUrl: e.target.value })} placeholder="https://" /></Field>
        <Field label="Android, optional"><Input value={androidUrl} onChange={(e) => onDevice({ androidUrl: e.target.value })} placeholder="https://" /></Field>
        <Field label="Desktop, optional"><Input value={desktopUrl} onChange={(e) => onDevice({ desktopUrl: e.target.value })} placeholder="https://" /></Field>
      </div>
    </div>
  );
}

export function SmartFields({
  payload,
  onChange,
  iosUrl,
  androidUrl,
  desktopUrl,
  onDevice,
}: {
  payload: CodePayload;
  onChange: (partial: Partial<CodePayload>) => void;
  iosUrl: string;
  androidUrl: string;
  desktopUrl: string;
  onDevice: (partial: { iosUrl?: string; androidUrl?: string; desktopUrl?: string }) => void;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Fallback URL" hint="Used when the device does not match a specific address.">
        <Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://" />
      </Field>
      <Field label="iOS"><Input value={iosUrl} onChange={(e) => onDevice({ iosUrl: e.target.value })} placeholder="https://" /></Field>
      <Field label="Android"><Input value={androidUrl} onChange={(e) => onDevice({ androidUrl: e.target.value })} placeholder="https://" /></Field>
      <Field label="Desktop"><Input value={desktopUrl} onChange={(e) => onDevice({ desktopUrl: e.target.value })} placeholder="https://" /></Field>
    </div>
  );
}

export function ContactFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="First name"><Input value={payload.firstName} onChange={(e) => onChange({ firstName: e.target.value })} /></Field>
      <Field label="Last name"><Input value={payload.lastName} onChange={(e) => onChange({ lastName: e.target.value })} /></Field>
      <Field label="Organization"><Input value={payload.org} onChange={(e) => onChange({ org: e.target.value })} /></Field>
      <Field label="Title"><Input value={payload.title} onChange={(e) => onChange({ title: e.target.value })} /></Field>
      <Field label="Phone"><Input value={payload.phone} onChange={(e) => onChange({ phone: e.target.value })} /></Field>
      <Field label="Email"><Input value={payload.email} onChange={(e) => onChange({ email: e.target.value })} /></Field>
      <Field label="Website"><Input value={payload.url} onChange={(e) => onChange({ url: e.target.value })} placeholder="https://" /></Field>
      <Field label="Street"><Input value={payload.address} onChange={(e) => onChange({ address: e.target.value })} /></Field>
    </div>
  );
}

export function WifiFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Network name"><Input value={payload.ssid} onChange={(e) => onChange({ ssid: e.target.value })} /></Field>
      <Field label="Password"><Input value={payload.wifiPassword} onChange={(e) => onChange({ wifiPassword: e.target.value })} /></Field>
      <Field label="Security">
        <Select value={payload.security} onChange={(e) => onChange({ security: e.target.value as CodePayload["security"] })}>
          <option value="WPA">WPA/WPA2</option>
          <option value="WEP">WEP</option>
          <option value="nopass">Open</option>
        </Select>
      </Field>
      <label className="flex items-center gap-2 pt-7 text-sm">
        <input type="checkbox" checked={payload.hidden} onChange={(e) => onChange({ hidden: e.target.checked })} />
        Hidden network
      </label>
    </div>
  );
}

export function SmsFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4">
      <Field label="Phone"><Input value={payload.phone} onChange={(e) => onChange({ phone: e.target.value })} /></Field>
      <Field label="Message already typed"><Textarea value={payload.message} onChange={(e) => onChange({ message: e.target.value })} /></Field>
    </div>
  );
}

export function EmailFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4">
      <Field label="To"><Input value={payload.email} onChange={(e) => onChange({ email: e.target.value })} /></Field>
      <Field label="Subject"><Input value={payload.subject} onChange={(e) => onChange({ subject: e.target.value })} /></Field>
      <Field label="Body"><Textarea value={payload.body} onChange={(e) => onChange({ body: e.target.value })} /></Field>
    </div>
  );
}

export function PhoneFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return <Field label="Number to call"><Input value={payload.phone} onChange={(e) => onChange({ phone: e.target.value })} /></Field>;
}

export function TextFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return <Field label="Text the scanner should read"><Textarea value={payload.text} onChange={(e) => onChange({ text: e.target.value })} /></Field>;
}

export function EventFields({ payload, onChange }: { payload: CodePayload; onChange: (partial: Partial<CodePayload>) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Title"><Input value={payload.eventTitle} onChange={(e) => onChange({ eventTitle: e.target.value })} /></Field>
      <Field label="Location"><Input value={payload.location} onChange={(e) => onChange({ location: e.target.value })} /></Field>
      <Field label="Starts"><Input type="datetime-local" value={payload.start} onChange={(e) => onChange({ start: e.target.value })} /></Field>
      <Field label="Ends"><Input type="datetime-local" value={payload.end} onChange={(e) => onChange({ end: e.target.value })} /></Field>
      <Field label="Details"><Textarea value={payload.details} onChange={(e) => onChange({ details: e.target.value })} /></Field>
    </div>
  );
}

export function Gs1Fields({
  gtin,
  lot,
  serial,
  routes,
  onIdentity,
  onRoutes,
}: {
  gtin: string;
  lot: string;
  serial: string;
  routes: MarketRule[];
  onIdentity: (partial: { gtin?: string; gs1Lot?: string; gs1Serial?: string }) => void;
  onRoutes: (routes: MarketRule[]) => void;
}) {
  function patch(index: number, partial: Partial<MarketRule>) {
    onRoutes(routes.map((rule, i) => (i === index ? { ...rule, ...partial } : rule)));
  }
  return (
    <div className="space-y-4">
      <Field label="GTIN" hint="8, 12, 13, or 14 digits. The check digit has to be valid.">
        <Input value={gtin} inputMode="numeric" onChange={(e) => onIdentity({ gtin: e.target.value })} placeholder="09501101530003" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Lot, optional" hint="Application identifier 10. 1–20 characters. No spaces or slashes.">
          <Input value={lot} onChange={(e) => onIdentity({ gs1Lot: e.target.value })} placeholder="LOT-2026" />
        </Field>
        <Field label="Serial, optional" hint="Application identifier 21. Leave blank for the whole lot.">
          <Input value={serial} onChange={(e) => onIdentity({ gs1Serial: e.target.value })} placeholder="SN100" />
        </Field>
      </div>
      <div className="space-y-3">
        <p className="text-sm text-muted">Typed links. A product page is required. Language and country are optional, and a closer match wins.</p>
        {routes.map((rule, index) => (
          <div key={index} className="grid gap-4 border border-line bg-surface p-4 sm:grid-cols-2">
            <Field label="Link type">
              <Select value={rule.linkType || "gs1:pip"} onChange={(e) => patch(index, { linkType: e.target.value })}>
                {GS1_LINK_TYPES.map((type) => (
                  <option key={type.id} value={type.id}>{type.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="URL"><Input value={rule.url} onChange={(e) => patch(index, { url: e.target.value })} placeholder="https://" /></Field>
            <Field label="Language" hint="Two letters, or blank.">
              <Input value={rule.lang} maxLength={2} onChange={(e) => patch(index, { lang: e.target.value.toLowerCase() })} placeholder="fr" />
            </Field>
            <Field label="Country" hint="Two letters, or blank.">
              <Input value={rule.region} maxLength={2} onChange={(e) => patch(index, { region: e.target.value.toUpperCase() })} placeholder="FR" />
            </Field>
            {routes.length > 1 ? (
              <div className="sm:col-span-2">
                <Button tone="quiet" onClick={() => onRoutes(routes.filter((_, i) => i !== index))}>Remove link</Button>
              </div>
            ) : null}
          </div>
        ))}
        {routes.length < 8 ? (
          <Button tone="ghost" onClick={() => onRoutes([...routes, { lang: "", region: "", url: "", linkType: "gs1:pip" }])}>Add typed link</Button>
        ) : null}
      </div>
    </div>
  );
}

export function MarketFields({ routes, onChange }: { routes: MarketRule[]; onChange: (routes: MarketRule[]) => void }) {
  function patch(index: number, partial: Partial<MarketRule>) {
    onChange(routes.map((rule, i) => (i === index ? { ...rule, ...partial } : rule)));
  }
  return (
    <section className="space-y-4">
      <h2 className="font-display text-2xl">Markets</h2>
      <p className="text-sm text-muted">Optional. Country beats language. A device-specific URL still wins. Eight rules at most. The country is stored as a two-letter code. The IP address is not.</p>
      {routes.map((rule, index) => (
        <div key={index} className="grid gap-4 border border-line bg-surface p-4 sm:grid-cols-3">
          <Field label="Language" hint="Two letters, or blank.">
            <Input value={rule.lang} maxLength={2} onChange={(e) => patch(index, { lang: e.target.value.toLowerCase() })} placeholder="fr" />
          </Field>
          <Field label="Country" hint="Two letters, or blank.">
            <Input value={rule.region} maxLength={2} onChange={(e) => patch(index, { region: e.target.value.toUpperCase() })} placeholder="FR" />
          </Field>
          <Field label="URL"><Input value={rule.url} onChange={(e) => patch(index, { url: e.target.value })} placeholder="https://" /></Field>
          <div className="sm:col-span-3">
            <Button tone="quiet" onClick={() => onChange(routes.filter((_, i) => i !== index))}>Remove market</Button>
          </div>
        </div>
      ))}
      {routes.length < 8 ? (
        <Button tone="ghost" onClick={() => onChange([...routes, { lang: "", region: "", url: "", linkType: "" }])}>Add market</Button>
      ) : null}
    </section>
  );
}
