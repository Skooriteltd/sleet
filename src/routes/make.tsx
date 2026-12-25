import { Link, createFileRoute } from "@tanstack/react-router";
import { QuickMaker } from "@/components/studio/quick-maker";
import { Wordmark } from "@/components/studio/wordmark";

export const Route = createFileRoute("/make")({ component: MakePage });

function MakePage() {
  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between gap-3 px-5 py-4 md:px-10">
        <Link to="/" aria-label="Sleet home">
          <Wordmark />
        </Link>
        <Link to="/app" className="inline-flex h-11 items-center text-sm text-ink-soft">
          Studio
        </Link>
      </header>
      <main className="mx-auto max-w-5xl px-5 pt-4 pb-16 md:px-10 md:pt-8">
        <p className="font-mono text-xs tracking-widest text-signal">SYMBOL</p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">A symbol while you type.</h1>
        <p className="mt-3 max-w-xl text-ink-soft">
          Paste a URL or any text. The preview updates immediately. Nothing here is saved. The studio is where a symbol joins the registry.
        </p>
        <div className="mt-8">
          <QuickMaker />
        </div>
      </main>
    </div>
  );
}
