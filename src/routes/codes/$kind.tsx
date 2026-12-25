import { Link, createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { SiteFrame, StudioLink } from "@/components/site/frame";
import { TypeMock } from "@/components/site/type-mock";
import { TYPE_SCENE, TYPE_STORY, sectorById } from "@/lib/sleet/catalog";
import { KIND_GROUPS, KIND_LABEL, isKind, publicPath } from "@/lib/sleet/model";

export const Route = createFileRoute("/codes/$kind")({ component: TypePage });

function TypePage() {
  const { kind: raw } = Route.useParams();
  if (!isKind(raw)) {
    return (
      <SiteFrame>
        <main className="mx-auto max-w-3xl px-5 py-16 md:px-10">
          <h1 className="font-display text-4xl">That code type is not in the studio.</h1>
          <Link to="/codes" className="mt-6 inline-flex h-11 items-center text-sm text-signal">
            All code types
          </Link>
        </main>
      </SiteFrame>
    );
  }
  return <LiveType kind={raw} />;
}

function LiveType({ kind }: { kind: keyof typeof TYPE_STORY }) {
  const story = TYPE_STORY[kind];
  const scene = TYPE_SCENE[kind];
  const sector = sectorById(scene.sector);
  const [href, setHref] = useState("");
  useEffect(() => setHref(publicPath(`/codes/${kind}`)), [kind]);
  const others = KIND_GROUPS.flatMap((group) => group.kinds).filter((item) => item !== kind);

  return (
    <SiteFrame>
      <main className="mx-auto grid max-w-6xl gap-10 px-5 py-8 md:grid-cols-12 md:px-10 md:py-14">
        <div className="md:col-span-7">
          <p className="font-mono text-xs tracking-widest text-signal">QR CODE · {KIND_LABEL[kind].toUpperCase()}</p>
          <h1 className="mt-3 font-display text-4xl md:text-5xl">{story.outcome}</h1>
          <p className="mt-5 text-lg text-ink-soft">{story.use}</p>
          <p className="mt-4 max-w-xl text-ink-soft">{story.print}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <StudioLink kind={kind}>Create this</StudioLink>
            <Link to="/codes" className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-4 text-sm">
              All types
            </Link>
          </div>
        </div>
        <div className="md:col-span-5">
          <TypeMock kind={kind} href={href} />
          {sector ? (
            <Link to="/markets/$sector" params={{ sector: sector.id }} className="mt-4 inline-flex h-11 items-center text-sm text-signal">
              Used in {sector.name}
            </Link>
          ) : null}
        </div>
        <aside className="md:col-span-12">
          <h2 className="font-mono text-xs tracking-widest text-muted">OTHER JOBS</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {others.map((item) => (
              <li key={item}>
                <Link to="/codes/$kind" params={{ kind: item }} className="inline-flex h-11 items-center rounded-md border border-line bg-surface px-3 text-sm">
                  {KIND_LABEL[item]}
                </Link>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    </SiteFrame>
  );
}
