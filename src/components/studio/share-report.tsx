import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui";
import { createShare, dropShare, fetchShare } from "@/lib/sleet/fns";
import { publicPath } from "@/lib/sleet/model";

export function ShareReport({ subject, subjectId }: { subject: "code" | "touchpoint"; subjectId: string }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["share", subject, subjectId],
    queryFn: () => fetchShare({ data: { subject, id: subjectId } }),
  });
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const token = query.data && "token" in query.data ? query.data.token : "";
  const href = token ? publicPath(`/share/${token}`) : "";

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["share", subject, subjectId] });
  }

  return (
    <section className="border border-line bg-surface p-4 md:p-5">
      <h2 className="font-medium">Share a report</h2>
      <p className="mt-1 text-sm text-muted">Totals, yield, and which rule opened. The destination and the scan rows stay here. Revoke the link to close it.</p>
      {token ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 truncate font-mono text-xs">{href}</p>
          <Button
            tone="ink"
            className="h-9"
            onClick={() => {
              void navigator.clipboard.writeText(href);
              setCopied(true);
            }}
          >
            {copied ? "Copied" : "Copy link"}
          </Button>
          <Button
            tone="ghost"
            className="h-9"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setError("");
              void dropShare({ data: { subject, id: subjectId } })
                .then((result) => {
                  if ("error" in result && typeof result.error === "string" && result.error) setError(result.error);
                })
                .finally(() => {
                  setBusy(false);
                  setCopied(false);
                  void refresh();
                });
            }}
          >
            Revoke
          </Button>
        </div>
      ) : (
        <Button
          className="mt-3"
          tone="ink"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            setError("");
            void createShare({ data: { subject, id: subjectId } })
              .then((result) => {
                if ("error" in result && result.error) setError(result.error);
              })
              .finally(() => {
                setBusy(false);
                void refresh();
              });
          }}
        >
          {busy ? "Creating…" : "Create a read-only link"}
        </Button>
      )}
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
    </section>
  );
}
