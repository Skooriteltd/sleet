import { createFileRoute } from "@tanstack/react-router";
import { SiteFrame } from "@/components/site/frame";
import { QuickMaker } from "@/components/studio/quick-maker";

export const Route = createFileRoute("/make")({ component: MakePage });

function MakePage() {
  return (
    <SiteFrame>
      <main className="mx-auto max-w-5xl px-5 pt-4 pb-16 md:px-10 md:pt-8">
        <p className="font-mono text-xs tracking-widest text-signal">QR CODE</p>
        <h1 className="mt-3 font-display text-4xl text-ink md:text-5xl">A QR code while you type.</h1>
        <p className="mt-3 max-w-xl text-ink-soft">Paste a URL or any text. The preview updates immediately. Nothing here is saved. The studio is where a code joins a campaign and starts a record.</p>
        <div className="mt-8">
          <QuickMaker />
        </div>
      </main>
    </SiteFrame>
  );
}