import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { SiteFrame } from "@/components/site/frame";
import { ApiGuide } from "@/components/studio/api-guide";
import type { ApiIndex } from "@/lib/sleet/index-doc";
import { publicPath } from "@/lib/sleet/model";

export const Route = createFileRoute("/developers")({ component: DevelopersPage });

function DevelopersPage() {
  const guide = useQuery({
    queryKey: ["public-api-index"],
    queryFn: async () => {
      const res = await fetch(publicPath("/api/v1"));
      if (!res.ok) throw new Error("The contract did not load.");
      return (await res.json()) as ApiIndex;
    },
  });

  return (
    <SiteFrame>
      <main className="mx-auto max-w-3xl px-5 py-8 md:px-10 md:py-14">
        <p className="font-mono text-xs tracking-widest text-signal">FOR A CONNECTED SYSTEM</p>
        <h1 className="mt-3 font-display text-4xl md:text-5xl">Create codes and read the scan record over HTTP.</h1>
        <p className="mt-4 text-lg text-ink-soft">
          This is the page for a packaging line, a store system, or a campaign tool. If you run the print and want the report, start in the studio instead.
        </p>
        <Link to="/" className="mt-4 inline-flex h-11 items-center text-sm text-signal">
          The product, for the people running the campaigns
        </Link>
        <div className="mt-10">
          {guide.isPending ? <p className="text-sm text-muted">Loading the contract.</p> : null}
          {guide.error ? <p className="text-sm text-danger">The contract did not load.</p> : null}
          {guide.data ? <ApiGuide doc={guide.data} /> : null}
        </div>
      </main>
    </SiteFrame>
  );
}
