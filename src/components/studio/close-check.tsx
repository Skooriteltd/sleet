import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui";
import { closeLatestVisit } from "@/lib/sleet/fns";
import { closeSnippet } from "@/lib/sleet/model";

const KINDS = [
  { id: "review", label: "Review", said: "a review" },
  { id: "signup", label: "Signup", said: "a signup" },
  { id: "add_to_cart", label: "Cart", said: "a cart" },
] as const;

export function CloseCheck({
  codeId,
  origin,
  latest,
}: {
  codeId: string;
  origin: string;
  latest: { id: string; scannedAt: string; closed: string } | null;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("review");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const snippet = origin ? closeSnippet(origin, kind) : "";
  const closed = latest?.closed ? KINDS.find((item) => item.id === latest.closed) : null;

  async function close() {
    setBusy(true);
    setNote("");
    const result = await closeLatestVisit({ data: { id: codeId, kind } });
    setBusy(false);
    if ("error" in result && result.error) {
      setNote(result.error);
      return;
    }
    if (!("kind" in result)) return;
    const said = KINDS.find((item) => item.id === result.kind)?.said ?? result.kind;
    setNote(result.created ? `Closed as ${said}.` : `Already closed as ${said}.`);
    await queryClient.invalidateQueries({ queryKey: ["code", codeId] });
    await queryClient.invalidateQueries({ queryKey: ["overview"] });
  }

  return (
    <section className="border border-line bg-surface p-4 md:p-5">
      <h2 className="font-medium">Close a visit</h2>
      <p className="mt-1 text-sm text-muted">The destination page sends this. One outcome per scan. Closing the latest one here is the check before the run ships.</p>
      {latest ? (
        <p className="mt-3 text-sm">{closed ? `Already closed as ${closed.said}.` : "The latest scan is still open."}</p>
      ) : (
        <p className="mt-3 text-sm text-muted">No scan to close yet. Open the short link once, then come back.</p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        {KINDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setKind(item.id)}
            className={kind === item.id ? "h-9 rounded-md bg-ink px-3 text-sm text-paper" : "h-9 rounded-md border border-line bg-surface px-3 text-sm"}
          >
            {item.label}
          </button>
        ))}
        <Button tone="ink" className="h-9" disabled={busy || !latest || Boolean(latest.closed)} onClick={() => void close()}>
          {busy ? "Closing…" : "Close latest scan"}
        </Button>
      </div>
      {note ? <p className="mt-2 text-sm">{note}</p> : null}
      {snippet ? <pre className="mt-4 overflow-x-auto rounded-md bg-ink p-4 font-mono text-xs text-paper">{snippet}</pre> : null}
    </section>
  );
}
