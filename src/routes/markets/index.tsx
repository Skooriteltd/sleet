import { Link, createFileRoute } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site/frame";
import { SECTORS } from "@/lib/sleet/catalog";
import { KIND_LABEL } from "@/lib/sleet/model";

export const Route = createFileRoute("/markets/")({ component: MarketsPage });

function MarketsPage() {
  return (
    <SiteFrame>
      <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-14">
        <p className="font-mono text-xs tracking-widest text-signal">VERTICAL MARKETS</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl md:text-5xl">The same code, a different job in each market.</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-soft">Sleet manages the symbol and the record. Packaging, retail, hospitality, events, and service print different things. They share the code, the route, and the scan.</p>
        <ul className="mt-10 grid gap-4 md:grid-cols-2">
          {SECTORS.map((sector) => (
            <li key={sector.id}>
              <Link to="/markets/$sector" params={{ sector: sector.id }} className="block h-full border border-line bg-surface p-5">
                <span className="font-display text-3xl">{sector.name}</span>
                <span className="mt-3 block text-ink-soft">{sector.line}</span>
                <span className="mt-4 block text-sm text-muted">{sector.kinds.map((kind) => KIND_LABEL[kind]).join(" · ")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </SiteFrame>
  );
}
