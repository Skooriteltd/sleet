import { Link, createFileRoute } from "@tanstack/react-router";
import { SiteFrame, StudioLink } from "@/components/site/frame";
import { TypeMock } from "@/components/site/type-mock";
import { SECTORS, TYPE_STORY, sectorById } from "@/lib/sleet/catalog";
import { KIND_LABEL, publicPath, type Kind } from "@/lib/sleet/model";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/markets/$sector")({ component: SectorPage });

function SectorPage() {
  const { sector: raw } = Route.useParams();
  const sector = sectorById(raw);
  if (!sector) {
    return (
      <SiteFrame>
        <main className="mx-auto max-w-3xl px-5 py-16 md:px-10">
          <h1 className="font-display text-4xl">That market is not on this page.</h1>
          <Link to="/markets" className="mt-6 inline-flex h-11 items-center text-sm text-signal">
            All markets
          </Link>
        </main>
      </SiteFrame>
    );
  }
  return <LiveSector sector={sector} />;
}

function LiveSector({ sector }: { sector: (typeof SECTORS)[number] }) {
  const [kind, setKind] = useState<Kind>(sector.kinds[0]);
  const [href, setHref] = useState("");
  const story = TYPE_STORY[kind];
  useEffect(() => setHref(publicPath(`/codes/${kind}`)), [kind]);

  return (
    <SiteFrame>
      <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-14">
        <p className="font-mono text-xs tracking-widest text-signal">{sector.name.toUpperCase()}</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl md:text-5xl">{sector.line}</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-soft">{sector.point}</p>
        <div className="mt-8 flex flex-wrap gap-2">
          {sector.kinds.map((item) => (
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
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <TypeMock kind={kind} href={href} />
          <div>
            <h2 className="font-display text-3xl">{story.outcome}</h2>
            <p className="mt-3 text-ink-soft">{story.use}</p>
            <p className="mt-3 text-sm text-ink-soft">{story.print}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <StudioLink kind={kind}>Create this</StudioLink>
              <Link to="/codes/$kind" params={{ kind }} className="inline-flex h-11 items-center px-3 text-sm text-signal">
                The code type
              </Link>
            </div>
          </div>
        </div>
        <ul className="mt-12 flex flex-wrap gap-2">
          {SECTORS.filter((item) => item.id !== sector.id).map((item) => (
            <li key={item.id}>
              <Link to="/markets/$sector" params={{ sector: item.id }} className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-3 text-sm">
                {item.name}
              </Link>
            </li>
          ))}
        </ul>
      </main>
    </SiteFrame>
  );
}
