import { useState } from "react";
import { Button, Pill } from "@/components/ui";
import type { CodeRow } from "@/lib/sleet/model";
import { symbolPath } from "@/lib/sleet/model";
import { inkedUrl, packetBase, printMark, printSheet, ruleLines, runManifest, splitPrintRun } from "@/lib/sleet/print";
import { saveZip, symbolFiles } from "@/components/studio/printer-packet";

export function PrintRun({
  placement,
  domainStatus,
  host,
  codes,
}: {
  placement: string;
  domainStatus: string;
  host: string;
  codes: CodeRow[];
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const { ready, held } = splitPrintRun(codes, domainStatus);

  async function download() {
    if (!host || ready.length === 0) return;
    setBusy(true);
    setNote("");
    try {
      const used = new Set<string>(["sleet-run"]);
      const files: { name: string; data: Uint8Array }[] = [];
      const listed: { name: string; path: string }[] = [];
      for (const code of ready) {
        const path = symbolPath(code);
        const base = packetBase(code.slug, used);
        const mark = printMark({ tracked: true, domainStatus: "verified" });
        files.push(
          ...(await symbolFiles({
            value: inkedUrl(host, code),
            design: code.design,
            base,
            sheet: printSheet({
              name: code.name,
              mark,
              inked: inkedUrl(host, code),
              path,
              gtin: code.kind === "gs1" ? code.gtin : "",
              lot: code.gs1Lot,
              serial: code.gs1Serial,
              lines: ruleLines(code),
            }),
          })),
        );
        listed.push({ name: code.name, path });
      }
      const manifest = runManifest({
        placement,
        host,
        ready: listed,
        held: held.map((code) => ({ name: code.name, reason: code.mark.reason })),
      });
      files.unshift({ name: "sleet-run.txt", data: new TextEncoder().encode(manifest) });
      const folder = placement.toLowerCase().replace(/[^a-z0-9-]+/g, "").replace(/^-|-$/g, "") || "placement";
      saveZip(files, `${folder}-print.zip`);
    } catch {
      setNote("Could not build the print run.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
      <div>
        <h2 className="font-medium">Symbols on this placement</h2>
        <p className="text-xs text-muted">
          {ready.length} print ready. {held.length} held back and left out of the file.
        </p>
      </div>
      <div className="flex items-center gap-3">
        {note ? <span className="text-xs text-danger">{note}</span> : null}
        <Button tone="ink" disabled={busy || ready.length === 0 || !host} onClick={() => void download()}>
          {busy ? "Packing…" : "Print run"}
        </Button>
      </div>
    </div>
  );
}

export function printPill(tracked: boolean, domainStatus: string) {
  const mark = printMark({ tracked, domainStatus });
  return <Pill tone={mark.ready ? "signal" : "copper"}>{mark.title}</Pill>;
}
