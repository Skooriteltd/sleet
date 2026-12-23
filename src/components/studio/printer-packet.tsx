import { useState } from "react";
import { Button } from "@/components/ui";
import type { Design } from "@/lib/sleet/model";
import { storeZip } from "@/lib/sleet/print";
import { renderQrSvg } from "@/lib/sleet/qr-svg";
import { renderQrPdf } from "@/lib/sleet/qr-pdf";

export function PrinterPacket({
  value,
  design,
  sheet,
  filename,
  disabled,
  images = true,
}: {
  value: string;
  design: Design;
  sheet: string;
  filename: string;
  disabled?: boolean;
  images?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        tone="ink"
        disabled={disabled || busy || (images && !value)}
        onClick={() => {
          setBusy(true);
          setNote("");
          void buildPacket(value, design, sheet, filename, images)
            .then(() => setNote(""))
            .catch(() => setNote("Could not build the packet."))
            .finally(() => setBusy(false));
        }}
      >
        {busy ? "Packing…" : "Printer packet"}
      </Button>
      {note ? <span className="text-xs text-danger">{note}</span> : null}
    </div>
  );
}

export async function symbolFiles(input: {
  value: string;
  design: Design;
  sheet: string;
  base: string;
}): Promise<{ name: string; data: Uint8Array }[]> {
  const svg = (await renderQrSvg(input.value, input.design)).replace(/<\?xml[^>]*>/, "");
  const png = await svgToPng(sized(svg));
  const pdf = renderQrPdf(svg);
  const text = new TextEncoder();
  return [
    { name: `${input.base}.svg`, data: text.encode(svg) },
    { name: `${input.base}.png`, data: png },
    { name: `${input.base}.pdf`, data: pdf },
    { name: `${input.base}.txt`, data: text.encode(input.sheet) },
  ];
}

export function saveZip(files: { name: string; data: Uint8Array }[], filename: string) {
  const zip = storeZip(files);
  const copy = new ArrayBuffer(zip.byteLength);
  new Uint8Array(copy).set(zip);
  const blob = new Blob([copy], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

async function buildPacket(value: string, design: Design, sheet: string, filename: string, images: boolean) {
  const base = filename.replace(/[^a-z0-9-]+/g, "") || "symbol";
  const text = new TextEncoder();
  if (!images) {
    saveZip([{ name: `${base}.txt`, data: text.encode(sheet) }], `${base}-print.zip`);
    return;
  }
  saveZip(await symbolFiles({ value, design, sheet, base }), `${base}-print.zip`);
}

function sized(svg: string): string {
  const box = svg.match(/viewBox="0 0 ([0-9.]+) ([0-9.]+)"/);
  if (!box || svg.includes(" width=")) return svg;
  return svg.replace("<svg ", `<svg width="${box[1]}" height="${box[2]}" `);
}

async function svgToPng(svg: string): Promise<Uint8Array> {
  const box = svg.match(/width="([0-9.]+)" height="([0-9.]+)"/);
  const width = Number(box?.[1] ?? 0) || 512;
  const height = Number(box?.[2] ?? 0) || width;
  const scale = Math.max(1, Math.min(4, Math.round(1024 / Math.max(width, height))));
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("no png");
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}
