import { Link, createFileRoute } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site/frame";
import { MARKS, TYPE_STORY } from "@/lib/sleet/catalog";
import { KIND_GROUPS, KIND_LABEL } from "@/lib/sleet/model";

export const Route = createFileRoute("/codes/")({ component: CodesPage });

function CodesPage() {
  const waiting = MARKS.filter((mark) => !mark.live);
  return (
    <SiteFrame>
      <main className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-14">
        <p className="font-mono text-xs tracking-widest text-signal">QR CODES</p>
        <h1 className="mt-3 max-w-3xl font-display text-4xl md:text-5xl">Choose what the scan should finish as.</h1>
        <p className="mt-4 max-w-2xl text-lg text-ink-soft">Each type is a different job: a page, a coupon, a video, a shop door, a contact. The studio only asks for the fields that type needs.</p>
        <ul className="mt-8 flex flex-wrap gap-2">
          {MARKS.map((mark) => (
            <li key={mark.id} className={mark.live ? "rounded-md bg-ink px-3 py-2 text-sm text-paper" : "rounded-md border border-line px-3 py-2 text-sm text-muted"}>
              {mark.name}
              {mark.live ? "" : " · not yet"}
            </li>
          ))}
        </ul>
        <div className="mt-12 space-y-12">
          {KIND_GROUPS.map((group) => (
            <section key={group.id}>
              <h2 className="font-mono text-xs tracking-widest text-muted">{group.label.toUpperCase()}</h2>
              <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                {group.kinds.map((kind) => {
                  const story = TYPE_STORY[kind];
                  return (
                    <li key={kind}>
                      <Link to="/codes/$kind" params={{ kind }} className="block h-full border border-line bg-surface p-5">
                        <span className="font-medium">{KIND_LABEL[kind]}</span>
                        <span className="mt-2 block text-ink-soft">{story.outcome}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        {waiting.length > 0 ? (
          <section className="mt-12 border-t border-line pt-8">
            <h2 className="font-medium">Not in the studio yet</h2>
            <ul className="mt-3 space-y-2 text-sm text-ink-soft">
              {waiting.map((mark) => (
                <li key={mark.id}>
                  {mark.name}. {mark.line}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </SiteFrame>
  );
}
