import { useEffect, useState } from "react";
import type { Design } from "@/lib/sleet/model";
import { renderQrSvg } from "@/lib/sleet/qr-svg";
import { renderQrPdf } from "@/lib/sleet/qr-pdf";
import { Button } from "@/components/ui";

export function QrSheet({
  value,
  design,
  filename,
  downloads = true,
}: {
  value: string;
  design: Design;
  filename: string;
  downloads?: boolean;
}) {
  const [svg, setSvg] = useState("");
  const signature = [
    value,
    design.fg,
    design.bg,
    design.eye,
    design.ecc,
    design.margin,
    design.frame,
    design.label,
    design.modules,
    design.eyes,
    design.logoShape,
    design.logo,
  ].join("\u0000");
  useEffect(() => {
    let live = true;
    const handle = window.setTimeout(() => {
      void renderQrSvg(value || "sleet", design).then((next) => {
        if (live) setSvg(next.replace(/<\?xml[^>]*>/, ""));
      });
    }, 40);
    return () => {
      live = false;
      window.clearTimeout(handle);
    };
  }, [signature]);

  return (
    <div className="border border-line bg-surface">
      <div className="relative p-6 sm:p-8">
        <span className="absolute left-3 top-3 h-4 w-4 border-l border-t border-ink" />
        <span className="absolute right-3 top-3 h-4 w-4 border-r border-t border-ink" />
        <span className="absolute bottom-3 left-3 h-4 w-4 border-b border-l border-ink" />
        <span className="absolute bottom-3 right-3 h-4 w-4 border-b border-r border-ink" />
        <div
          className="mx-auto w-full max-w-64 [&_svg]:h-auto [&_svg]:w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>
      <div className="flex gap-2 border-t border-line p-3">
        <Button
          tone="ghost"
          className="flex-1"
          disabled={!downloads || !svg}
          onClick={() => downloadText(`${filename}.svg`, svg, "image/svg+xml")}
        >
          SVG
        </Button>
        <Button tone="ghost" className="flex-1" disabled={!downloads || !svg} onClick={() => void downloadPng(svg, filename)}>
          PNG
        </Button>
        <Button tone="ghost" className="flex-1" disabled={!downloads || !svg} onClick={() => downloadPdf(svg, filename)}>
          PDF
        </Button>
      </div>
    </div>
  );
}

function downloadText(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadPdf(svg: string, filename: string) {
  const bytes = renderQrPdf(svg);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  const url = URL.createObjectURL(new Blob([copy], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.pdf`;
  a.click();
  URL.revokeObjectURL(url);
}

async function downloadPng(svg: string, filename: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1024, 1024);
    ctx.drawImage(img, 0, 0, 1024, 1024);
    const png = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = png;
    a.download = `${filename}.png`;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
