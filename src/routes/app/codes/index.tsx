import { Link, createFileRoute } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Input, Pill, Textarea, statusTone } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchCodes, fetchSettings, importLinks, loadSample } from "@/lib/sleet/fns";
import { KIND_LABEL, publicPath, symbolPath, type Kind } from "@/lib/sleet/model";
import { printMark } from "@/lib/sleet/print";

export const Route = createFileRoute("/app/codes/")({
  validateSearch: (search: Record<string, unknown>): { q: string } => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
  component: CodesPage,
});

type Segment = "live" | "watch" | "archived" | "all";

function CodesPage() {
  const queryClient = useQueryClient();
  const search = Route.useSearch();
  const [q, setQ] = useState(search.q);
  const [filter, setFilter] = useState(search.q);
  const [segment, setSegment] = useState<Segment>(search.q ? "all" : "live");
  const [bulk, setBulk] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  useEffect(() => {
    setQ(search.q);
    setFilter(search.q);
    if (search.q) setSegment("all");
  }, [search.q]);
  useEffect(() => {
    const timer = setTimeout(() => setFilter(q.trim()), 250);
    return () => clearTimeout(timer);
  }, [q]);
  const query = useInfiniteQuery({
    queryKey: ["codes", filter],
    initialPageParam: "",
    queryFn: ({ pageParam }) => fetchCodes({ data: { cursor: pageParam || undefined, q: filter } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });

  if (query.isLoading) return <p className="text-sm text-muted">Loading symbols…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  const all = query.data?.pages.flatMap((page) => page.codes) ?? [];
  const filtered = all.filter((code) => {
    if (segment === "live") return code.effective === "active";
    if (segment === "watch") return code.effective === "paused" || code.effective === "expired" || code.effective === "scheduled";
    if (segment === "archived") return code.status === "archived";
    return true;
  });
  const counts = {
    live: all.filter((code) => code.effective === "active").length,
    watch: all.filter((code) => code.effective === "paused" || code.effective === "expired" || code.effective === "scheduled").length,
    archived: all.filter((code) => code.status === "archived").length,
    all: all.length,
  };

  async function onImport() {
    const urls = bulk.split(/\n/).map((line) => line.trim()).filter(Boolean);
    setBusy(true);
    const result = await importLinks({ data: urls });
    setBusy(false);
    if ("error" in result && result.error && !("created" in result)) {
      setNote(result.error);
      return;
    }
    if ("created" in result && result.created) {
      const problems = result.errors ?? [];
      setNote(`Created ${result.created.length}. ${problems.length ? problems.slice(0, 2).join(" ") : ""}`);
      setBulk("");
      await queryClient.invalidateQueries({ queryKey: ["codes"] });
      await queryClient.invalidateQueries({ queryKey: ["overview"] });
    }
  }

  async function onSample() {
    setBusy(true);
    const result = await loadSample();
    setBusy(false);
    if ("error" in result && result.error) {
      setNote(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["codes"] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
    await queryClient.invalidateQueries({ queryKey: ["touchpoints"] });
  }

  const stored = settings.data?.domainStatus ?? "none";
  const host = stored === "verified" && settings.data?.domainHost ? `https://${settings.data.domainHost}` : "";
  const domainStatus = host ? "verified" : stored === "pending" ? "pending" : "none";

  async function copyLink(code: { slug: string; kind: Kind; gtin: string; gs1Lot: string; gs1Serial: string }) {
    const path = symbolPath(code);
    await navigator.clipboard.writeText(host ? `${host}${path}` : publicPath(path));
    setCopied(code.slug);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal">INVENTORY</p>
          <h1 className="mt-2 font-display text-4xl">Symbols</h1>
          <p className="mt-2 max-w-xl text-sm text-ink-soft">Tracked codes keep the print. Static codes bake the payload into the symbol and have to be reprinted.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button tone="ghost" disabled={filtered.length === 0} onClick={() => exportCsv(filtered)}>Export CSV</Button>
          <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink">
            New symbol
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, slug, destination, tag" className="max-w-sm" />
        <div className="flex flex-wrap gap-1">
          {(["live", "watch", "archived", "all"] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setSegment(id)}
              className={id === segment ? "h-11 rounded-md bg-ink px-3 text-sm text-paper" : "h-11 rounded-md px-3 text-sm text-ink-soft"}
            >
              {id === "live" ? "Live" : id === "watch" ? "Watch" : id === "archived" ? "Archived" : "All"}
              <span className="ml-2 font-mono text-xs tabular-nums">{counts[id]}</span>
            </button>
          ))}
        </div>
      </div>
      {all.length === 0 ? (
        <div className="border border-dashed border-line bg-surface p-8">
          <h2 className="font-display text-3xl">{filter ? "Nothing matches" : "Nothing printed yet"}</h2>
          {filter ? null : (
            <>
              <p className="mt-2 max-w-lg text-ink-soft">Create a tracked link, or load a sample studio with touchpoints and a fortnight of scans so the ledger is not empty while you evaluate the product.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
                  Compose one
                </Link>
                <Button tone="ghost" disabled={busy} onClick={() => void onSample()}>
                  Load sample studio
                </Button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto border border-line bg-surface">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="bg-paper-2 text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Symbol</th>
                <th className="px-3 py-3 font-medium">Rules</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Scans</th>
                <th className="px-3 py-3 font-medium">Destination</th>
                <th className="px-3 py-3 font-medium"><span className="sr-only">Copy</span></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((code) => {
                const mark = printMark({ tracked: code.tracked, domainStatus });
                return (
                <tr key={code.id} className="border-t border-line">
                  <td className="px-3 py-3">
                    <Link to="/app/codes/$codeId" params={{ codeId: code.id }} className="font-medium">
                      {code.name}
                    </Link>
                    <p className="font-mono text-xs text-muted">
                      {KIND_LABEL[code.kind]} · {code.tracked ? symbolPath(code) : "static"}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-soft">
                    <Rules code={code} />
                  </td>
                  <td className="px-3 py-3">
                    <Pill tone={statusTone(code.effective)}>{code.effective.replace("_", " ")}</Pill>
                    <span className="ml-2"><Pill tone={mark.ready ? "signal" : "copper"}>{mark.title}</Pill></span>
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {code.scanCount}
                    <span className="text-muted"> / {code.uniqueCount}</span>
                  </td>
                  <td className="max-w-xs truncate px-3 py-3 text-muted">{code.destination}</td>
                  <td className="px-3 py-3">
                    {code.tracked ? (
                      <button type="button" className="grid h-11 w-11 place-items-center text-muted" aria-label="Copy short link" onClick={() => void copyLink(code)}>
                        {copied === code.slug ? <Check className="h-4 w-4 text-signal" /> : <Copy className="h-4 w-4" />}
                      </button>
                    ) : null}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
          {filtered.length === 0 ? <p className="p-4 text-sm text-muted">Nothing in this view. Try All.</p> : null}
          {query.hasNextPage ? (
            <div className="border-t border-line p-3">
              <Button tone="ghost" disabled={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                {query.isFetchingNextPage ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </div>
      )}
      <section className="border-t border-line pt-6">
        <button type="button" className="text-sm font-medium" onClick={() => setImportOpen((open) => !open)}>
          {importOpen ? "Hide import" : "Import links"}
        </button>
        {importOpen ? (
          <div className="mt-3">
            <p className="text-sm text-muted">One http(s) URL per line. Up to 25 tracked links, tagged import.</p>
            <Textarea className="mt-3" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"https://brand.example/a\nhttps://brand.example/b"} />
            <Button className="mt-3" tone="ink" disabled={busy || !bulk.trim()} onClick={() => void onImport()}>
              Import
            </Button>
          </div>
        ) : null}
        {note ? <p className="mt-3 text-sm text-ink-soft">{note}</p> : null}
      </section>
    </div>
  );
}

function Rules({ code }: { code: { tracked: boolean; hasPassword: boolean; scanLimit: number | null; expiresAt: string | null; touchpointName: string | null; tags: string } }) {
  const bits = [
    code.tracked ? "Tracked" : "Static",
    code.hasPassword ? "Password" : "",
    code.scanLimit != null ? `Cap ${code.scanLimit}` : "",
    code.expiresAt ? `Until ${new Date(code.expiresAt).toLocaleDateString()}` : "",
    code.touchpointName ?? "",
    code.tags,
  ].filter(Boolean);
  return <span>{bits.join(" · ")}</span>;
}

function csvCell(value: string | number | boolean | null) {
  const text = value == null ? "" : String(value);
  return `"${text.replaceAll('"', '""')}"`;
}

function exportCsv(rows: { name: string; slug: string; kind: string; effective: string; tracked: boolean; scanCount: number; uniqueCount: number; destination: string; scanLimit: number | null; expiresAt: string | null }[]) {
  const header = ["name", "slug", "kind", "status", "tracked", "scans", "unique", "scan_limit", "expires_at", "destination"];
  const lines = [
    header.join(","),
    ...rows.map((code) =>
      [code.name, code.slug, code.kind, code.effective, code.tracked, code.scanCount, code.uniqueCount, code.scanLimit ?? "", code.expiresAt ?? "", code.destination]
        .map(csvCell)
        .join(","),
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "sleet-codes.csv";
  anchor.click();
  URL.revokeObjectURL(url);
}
