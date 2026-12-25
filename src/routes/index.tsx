import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteFrame, StudioLink } from "@/components/site/frame";
import { TypeMock } from "@/components/site/type-mock";
import { SECTORS, TYPE_STORY } from "@/lib/sleet/catalog";
import { KIND_GROUPS, KIND_LABEL, publicPath, type Kind } from "@/lib/sleet/model";

export const Route = createFileRoute("/")({ component: Home });

const SCAN_ROW = [
  ["When", "Tue 14:12"],
  ["Device", "iPhone"],
  ["Phone", "First time on this code"],
  ["Place", "Lagos"],
] as const;

function Home() {
  const [kind, setKind] = useState<Kind>("link");
  const [href, setHref] = useState("");
  const story = TYPE_STORY[kind];
  useEffect(() => setHref(publicPath(`/codes/${kind}`)), [kind]);

  return (
    <SiteFrame>
      <section className="mx-auto max-w-6xl px-5 pb-4 pt-8 md:px-10 md:pt-16">
        <p className="font-mono text-xs tracking-widest text-signal">SYMBOL MANAGEMENT & INTELLIGENCE</p>
        <h1 className="mt-4 max-w-4xl font-display text-4xl leading-tight sm:text-5xl md:text-6xl">The code stays in the market. The campaign does not have to.</h1>
        <p className="mt-6 max-w-2xl text-lg text-ink-soft">
          Sleet is the registry and the record for packaging, retail, hospitality, events, and service. Print the QR code once. Change the page, the film, or the offer after it is in the field. See whether that placement was used.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <StudioLink>Open the studio</StudioLink>
          <Link to="/markets" className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-4 text-sm font-medium">
            See the markets
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-8 md:px-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-3xl">Five markets. One record.</h2>
          <Link to="/markets" className="inline-flex h-11 items-center text-sm text-signal">
            All markets
          </Link>
        </div>
        <ul className="mt-6 grid gap-3 md:grid-cols-2">
          {SECTORS.map((sector) => (
            <li key={sector.id}>
              <Link to="/markets/$sector" params={{ sector: sector.id }} className="block h-full border border-line bg-surface p-5">
                <span className="font-medium">{sector.name}</span>
                <span className="mt-2 block text-ink-soft">{sector.line}</span>
                <span className="mt-3 block text-sm text-muted">{sector.kinds.map((item) => KIND_LABEL[item]).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto max-w-6xl px-5 py-6 md:px-10">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="font-display text-3xl">What the scan finishes as</h2>
          <Link to="/codes" className="inline-flex h-11 items-center text-sm text-signal">
            All code types
          </Link>
        </div>
        <ul className="mt-6 space-y-5">
          {KIND_GROUPS.map((group) => (
            <li key={group.id}>
              <p className="font-mono text-xs tracking-widest text-muted">{group.label.toUpperCase()}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {group.kinds.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setKind(item)}
                    className={item === kind ? "h-11 rounded-md bg-ink px-3 text-sm text-paper" : "h-11 rounded-md border border-line bg-surface px-3 text-sm"}
                  >
                    {KIND_LABEL[item]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-8 grid items-start gap-8 lg:grid-cols-2">
          <TypeMock kind={kind} href={href} />
          <div>
            <p className="font-mono text-xs tracking-widest text-signal">{KIND_LABEL[kind].toUpperCase()}</p>
            <h3 className="mt-3 font-display text-3xl">{story.outcome}</h3>
            <p className="mt-3 text-ink-soft">{story.print}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <StudioLink kind={kind}>Create this</StudioLink>
              <Link to="/codes/$kind" params={{ kind }} className="inline-flex h-11 items-center px-3 text-sm text-signal">
                Read the use
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 md:grid-cols-2 md:px-10">
        <div>
          <h2 className="font-display text-3xl">What the placement tells you</h2>
          <p className="mt-3 text-ink-soft">Time, device, and whether that phone has scanned this code before. A city is stored when the network provides one. The network address is not kept.</p>
          <figure className="mt-6 border border-line bg-surface">
            <figcaption className="border-b border-line px-4 py-3 text-sm text-muted">An illustration of one row. Not a live campaign.</figcaption>
            <dl className="grid grid-cols-2">
              {SCAN_ROW.map(([label, value]) => (
                <div key={label} className="border-b border-line px-4 py-3 even:border-l">
                  <dt className="font-mono text-xs tracking-widest text-muted">{label.toUpperCase()}</dt>
                  <dd className="mt-1">{value}</dd>
                </div>
              ))}
            </dl>
          </figure>
        </div>
        <div>
          <h2 className="font-display text-3xl">After the print run</h2>
          <dl className="mt-6 divide-y divide-line border-y border-line">
            <div className="py-4">
              <dt className="font-medium">The page can move</dt>
              <dd className="mt-1 text-ink-soft">A link, video, profile, place, offer, or pack code stays tracked. Change the destination. The ink stays on the pack, the poster, or the window.</dd>
            </div>
            <div className="py-4">
              <dt className="font-medium">Some codes are the content</dt>
              <dd className="mt-1 text-ink-soft">A contact, a Wi-Fi password, a phone number, or a calendar entry is printed into the code. The studio says so before you commit a run.</dd>
            </div>
            <div className="py-4">
              <dt className="font-medium">The market is the unit</dt>
              <dd className="mt-1 text-ink-soft">Compare the window with the carton, not a folder of files. The record is the same shape in every sector.</dd>
            </div>
          </dl>
        </div>
      </section>
    </SiteFrame>
  );
}