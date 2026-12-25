import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Composer } from "@/components/studio/composer";
import { KIND_DETAIL, KIND_GROUPS, KIND_LABEL, isKind, type Kind } from "@/lib/sleet/model";

export const Route = createFileRoute("/app/codes/new")({
  validateSearch: (search: Record<string, unknown>): { kind?: Kind } => ({
    kind: typeof search.kind === "string" && isKind(search.kind) ? search.kind : undefined,
  }),
  component: NewCode,
});

function NewCode() {
  const initial = Route.useSearch().kind ?? null;
  const [kind, setKind] = useState<Kind | null>(initial);
  if (!kind) {
    return (
      <div className="space-y-6">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">NEW SYMBOL</p>
          <h1 className="mt-2 font-display text-4xl">Choose a type</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">Each type asks for different details. You pick one, then fill only that form.</p>
        </div>
        <div className="space-y-8">
          {KIND_GROUPS.map((group) => (
            <section key={group.id}>
              <h2 className="font-mono text-xs tracking-widest text-muted">{group.label.toUpperCase()}</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.kinds.map((item) => (
                  <li key={item}>
                    <button
                      type="button"
                      onClick={() => setKind(item)}
                      className="h-full w-full border border-line bg-surface p-4 text-left"
                    >
                      <span className="font-medium">{KIND_LABEL[item]}</span>
                      <span className="mt-2 block text-sm text-ink-soft">{KIND_DETAIL[item]}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">{KIND_LABEL[kind].toUpperCase()}</p>
          <h1 className="mt-2 font-display text-4xl">New {KIND_LABEL[kind].toLowerCase()}</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">{KIND_DETAIL[kind]}</p>
        </div>
        <button type="button" className="h-11 text-sm text-signal" onClick={() => setKind(null)}>
          Change type
        </button>
      </div>
      <Composer key={kind} kind={kind} />
    </div>
  );
}
