import { Link, createFileRoute } from "@tanstack/react-router";
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Input, Pill, Textarea, statusTone } from "@/components/ui";
import { RedirectToSignIn } from "@/lib/auth/gates";
import { fetchCodes, fetchPublicConfig, fetchSettings, fetchTags, importLinks, loadSample } from "@/lib/sleet/fns";
import { KIND_LABEL, KINDS, publicPath, symbolPath, type Kind } from "@/lib/sleet/model";
import { studioPress } from "@/lib/sleet/hosts";
import { printMark } from "@/lib/sleet/print";
import { csvCell } from "@/lib/sleet/csv";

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
  const [kind, setKind] = useState<Kind | "">("");
  const [tag, setTag] = useState("");
  const [bulk, setBulk] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState("");
  const config = useQuery({ queryKey: ["public-config"], queryFn: () => fetchPublicConfig() });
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
    queryKey: ["codes", filter, segment, kind, tag],
    initialPageParam: "",
    queryFn: ({ pageParam }) => fetchCodes({ data: { cursor: pageParam || undefined, q: filter, segment, kind, tag } }),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
  const settings = useQuery({ queryKey: ["settings"], queryFn: () => fetchSettings() });
  const tags = useQuery({ queryKey: ["tags"], queryFn: () => fetchTags() });

  if (query.isLoading) return <p className="text-sm text-muted">Loading symbols…</p>;
  if (query.error) {
    const message = query.error instanceof Error ? query.error.message : "Could not load.";
    if (/unauthorized/i.test(message)) return <RedirectToSignIn />;
    return <p className="text-sm text-danger">{message}</p>;
  }
  const rows = query.data?.pages.flatMap((page) => page.codes) ?? [];
  const counts = query.data?.pages[0]?.counts ?? { live: 0, watch: 0, archived: 0, all: 0 };

  async function onExport() {
    const exported: typeof rows = [];
    let cursor = "";
    setBusy(true);
    try {
      for (let page = 0; page < 50; page += 1) {
        const next = await fetchCodes({ data: { cursor: cursor || undefined, q: filter, segment, kind, tag } });
        exported.push(...next.codes);
        if (!next.nextCursor) {
          exportCsv(exported);
          return;
        }
        cursor = next.nextCursor;
      }
      setNote("Export stopped at 2,000 symbols.");
      exportCsv(exported);
    } catch {
      setNote("Export failed.");
    } finally {
      setBusy(false);
    }
  }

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

  const press = studioPress(settings.data);
  const host = press.host;
  const domainStatus = press.domainStatus;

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
          <Button tone="ghost" disabled={busy || counts[segment] === 0} onClick={() => void onExport()}>Export CSV</Button>
          <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink">
            New symbol
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, slug, destination, tag" className="max-w-sm" />
        <select
          aria-label="Type"
          value={kind}
          onChange={(e) => setKind(e.target.value as Kind | "")}
          className="h-11 max-w-full rounded-md border border-line bg-surface px-3 text-sm"
        >
          <option value="">All types</option>
          {KINDS.map((item) => (
            <option key={item} value={item}>{KIND_LABEL[item]}</option>
          ))}
        </select>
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
      {tags.data && tags.data.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTag("")}
            className={tag === "" ? "h-9 rounded-full bg-ink px-3 text-sm text-paper" : "h-9 rounded-full border border-line px-3 text-sm"}
          >
            All tags
          </button>
          {tags.data.map((row) => (
            <button
              key={row.tag}
              type="button"
              onClick={() => {
                setTag(row.tag);
                setSegment("all");
              }}
              className={tag === row.tag ? "h-9 rounded-full bg-ink px-3 text-sm text-paper" : "h-9 rounded-full border border-line px-3 text-sm"}
            >
              {row.tag}
              <span className="ml-2 font-mono text-xs tabular-nums">{row.count}</span>
            </button>
          ))}
        </div>
      ) : null}
      {counts.all === 0 ? (
        <div className="border border-dashed border-line bg-surface p-8">
          <h2 className="font-display text-3xl">{filter ? "Nothing matches" : "Nothing printed yet"}</h2>
          {filter ? null : (
            <>
              <p className="mt-2 max-w-lg text-ink-soft">Create a tracked link. The short URL stays on the piece. The destination can change later.</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link to="/app/codes/new" className="inline-flex h-11 items-center rounded-md bg-ink px-4 text-sm font-medium text-paper">
                  Compose one
                </Link>
                {config.data?.sample ? (
                  <Button tone="ghost" disabled={busy} onClick={() => void onSample()}>
                    Load sample studio
                  </Button>
                ) : null}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className={query.isPlaceholderData ? "overflow-x-auto border border-line bg-surface opacity-60" : "overflow-x-auto border border-line bg-surface"}>
          <table className="w-full text-left text-sm">
            <thead className="bg-paper-2 text-muted">
              <tr>
                <th className="px-3 py-3 font-medium">Symbol</th>
                <th className="hidden px-3 py-3 font-medium md:table-cell">Rules</th>
                <th className="px-3 py-3 font-medium">Status</th>
                <th className="px-3 py-3 font-medium">Scans</th>
                <th className="hidden px-3 py-3 font-medium lg:table-cell">Destination</th>
                <th className="px-3 py-3 font-medium"><span className="sr-only">Copy</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((code) => {
                const mark = printMark({ tracked: code.tracked, domainStatus, margin: code.design.margin });
                return (
                <tr key={code.id} className="border-t border-line">
                  <td className="min-w-0 px-3 py-3">
                    <Link to="/app/codes/$codeId" params={{ codeId: code.id }} className="font-medium break-words">
                      {code.name}
                    </Link>
                    <p className="font-mono text-xs break-all text-muted">
                      {KIND_LABEL[code.kind]} · {code.tracked ? symbolPath(code) : "static"}
                    </p>
                    <p className="mt-1 truncate text-xs text-muted lg:hidden">{code.destination}</p>
                  </td>
                  <td className="hidden px-3 py-3 text-xs text-ink-soft md:table-cell">
                    <Rules code={code} />
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <Pill tone={statusTone(code.effective)}>{code.effective.replace("_", " ")}</Pill>
                      <Pill tone={mark.ready ? "signal" : "copper"}>{mark.title}</Pill>
                    </div>
                  </td>
                  <td className="px-3 py-3 tabular-nums">
                    {code.scanCount}
                    <span className="text-muted"> / {code.uniqueCount}</span>
                  </td>
                  <td className="hidden max-w-xs truncate px-3 py-3 text-muted lg:table-cell">{code.destination}</td>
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
          {rows.length === 0 ? <p className="p-4 text-sm text-muted">Nothing in this view. Try All.</p> : null}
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
