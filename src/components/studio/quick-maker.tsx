import { useEffect, useState } from "react";
import { Button, Field, Input, Select, Textarea } from "@/components/ui";
import { colorsContrast, defaultDesign, type Design, type EyeStyle, type FrameStyle, type ModuleStyle } from "@/lib/sleet/model";
import { renderQrSvg } from "@/lib/sleet/qr-svg";

const LEVELS: { id: Design["ecc"]; label: string }[] = [
  { id: "L", label: "L — about 7% recovery" },
  { id: "M", label: "M — about 15% recovery" },
  { id: "Q", label: "Q — about 25% recovery" },
  { id: "H", label: "H — about 30% recovery" },
];

export function QuickMaker() {
  const [text, setText] = useState("https://sleet.studio");
  const [fg, setFg] = useState("#121714");
  const [bg, setBg] = useState("#f3f4ef");
  const [fgDraft, setFgDraft] = useState("#121714");
  const [bgDraft, setBgDraft] = useState("#f3f4ef");
  const [ecc, setEcc] = useState<Design["ecc"]>("M");
  const [modules, setModules] = useState<ModuleStyle>("square");
  const [eyes, setEyes] = useState<EyeStyle>("square");
  const [frame, setFrame] = useState<FrameStyle>("none");
  const [label, setLabel] = useState("");
  const [size, setSize] = useState(320);
  const [svg, setSvg] = useState("");
  const [fault, setFault] = useState("");

  const contrastOk = colorsContrast(fg, bg);
  const value = text.trim();
  const [drawn, setDrawn] = useState(value);

  useEffect(() => {
    const handle = window.setTimeout(() => setDrawn(value), 40);
    return () => window.clearTimeout(handle);
  }, [value]);

  useEffect(() => {
    if (!drawn) {
      setSvg("");
      setFault("");
      return;
    }
    let live = true;
    const design: Design = {
      ...defaultDesign(),
      fg,
      bg,
      eye: fg,
      ecc,
      frame,
      label: frame === "banner" ? label : "",
      modules,
      eyes,
      logo: "",
    };
    void renderQrSvg(drawn, design)
      .then((next) => {
        if (!live) return;
        setSvg(next.replace(/<\?xml[^>]*>/, ""));
        setFault("");
      })
      .catch(() => {
        if (!live) return;
        setSvg("");
        setFault("That text is too long for this error-correction level. Shorten it, or drop to L.");
      });
    return () => {
      live = false;
    };
  }, [drawn, fg, bg, ecc, modules, eyes, frame, label]);

  const status = !value
    ? "Waiting for a URL or some text."
    : fault
      ? fault
      : contrastOk
        ? "Symbol updated."
        : "Those colors are too close to print. Download stays off.";

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="order-2 space-y-5 lg:order-1">
        <Field label="URL or text" hint="Encoded exactly as written. Include https:// if it should open as a link.">
          <Textarea
            value={text}
            maxLength={1800}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => setText(event.target.value)}
            placeholder="https://example.com or any note"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorField
            label="Foreground"
            pickerId="qr-fg"
            hexId="qr-fg-hex"
            draft={fgDraft}
            value={fg}
            onDraft={setFgDraft}
            onCommit={(next) => {
              setFg(next);
              setFgDraft(next);
            }}
          />
          <ColorField
            label="Background"
            pickerId="qr-bg"
            hexId="qr-bg-hex"
            draft={bgDraft}
            value={bg}
            onDraft={setBgDraft}
            onCommit={(next) => {
              setBg(next);
              setBgDraft(next);
            }}
          />
        </div>
        {contrastOk ? null : (
          <p className="text-sm text-copper" role="status">
            Foreground and background are too close to print. Download stays off.
          </p>
        )}
        <Field label="Size" hint={`PNG downloads at ${size} × ${size} pixels. The preview scales to fit.`}>
          <input
            type="range"
            min={160}
            max={1024}
            step={32}
            value={size}
            aria-valuemin={160}
            aria-valuemax={1024}
            aria-valuenow={size}
            aria-valuetext={`${size} pixels`}
            onChange={(event) => setSize(Number(event.target.value))}
            className="h-11 w-full accent-signal"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Body">
            <Select value={modules} onChange={(event) => setModules(event.target.value as ModuleStyle)}>
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="dot">Dots</option>
              <option value="diamond">Diamond</option>
            </Select>
          </Field>
          <Field label="Eyes">
            <Select value={eyes} onChange={(event) => setEyes(event.target.value as EyeStyle)}>
              <option value="square">Square</option>
              <option value="rounded">Rounded</option>
              <option value="circle">Circle</option>
            </Select>
          </Field>
          <Field label="Frame">
            <Select value={frame} onChange={(event) => setFrame(event.target.value as FrameStyle)}>
              <option value="none">None</option>
              <option value="banner">Banner</option>
              <option value="plate">Plate</option>
            </Select>
          </Field>
          <Field label="Banner text">
            <Input value={label} disabled={frame !== "banner"} maxLength={24} onChange={(event) => setLabel(event.target.value)} />
          </Field>
        </div>
        <Field label="Error correction" hint="Higher levels survive damage and distance, and hold less text.">
          <Select value={ecc} onChange={(event) => setEcc(event.target.value as Design["ecc"])}>
            {LEVELS.map((level) => (
              <option key={level.id} value={level.id}>
                {level.label}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <aside className="order-1 lg:sticky lg:top-6 lg:order-2">
        <div className="border border-line bg-surface">
          <div className="relative p-6">
            <span className="absolute top-3 left-3 h-4 w-4 border-t border-l border-ink" />
            <span className="absolute top-3 right-3 h-4 w-4 border-t border-r border-ink" />
            <span className="absolute bottom-3 left-3 h-4 w-4 border-b border-l border-ink" />
            <span className="absolute right-3 bottom-3 h-4 w-4 border-r border-b border-ink" />
            {svg ? (
              <div
                className="mx-auto w-full max-w-80 [&_svg]:h-auto [&_svg]:w-full"
                style={{ background: bg }}
                dangerouslySetInnerHTML={{ __html: svg }}
                role="img"
                aria-label="QR code preview"
              />
            ) : (
              <div className="grid aspect-square w-full place-items-center px-6 text-center text-sm text-muted">
                {fault || "The symbol appears as you type."}
              </div>
            )}
          </div>
          <div className="border-t border-line p-3">
            <Button tone="ink" className="w-full" disabled={!svg || !contrastOk} onClick={() => void downloadPng(svg, size, bg)}>
              Download PNG
            </Button>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          {status}
        </p>
      </aside>
    </div>
  );
}

function ColorField({
  label,
  pickerId,
  hexId,
  draft,
  value,
  onDraft,
  onCommit,
}: {
  label: string;
  pickerId: string;
  hexId: string;
  draft: string;
  value: string;
  onDraft: (next: string) => void;
  onCommit: (next: string) => void;
}) {
  const invalid = !/^#[0-9a-fA-F]{6}$/.test(draft);
  return (
    <div>
      <label htmlFor={pickerId} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex gap-2">
        <Input
          id={pickerId}
          type="color"
          value={value}
          onChange={(event) => onCommit(event.target.value.toLowerCase())}
          className="w-14 shrink-0 p-1"
          aria-label={`${label} color`}
        />
        <Input
          id={hexId}
          value={draft}
          spellCheck={false}
          autoCapitalize="off"
          aria-label={`${label} hex`}
          aria-invalid={invalid}
          onChange={(event) => {
            const next = event.target.value;
            onDraft(next);
            if (/^#[0-9a-fA-F]{6}$/.test(next)) onCommit(next.toLowerCase());
          }}
          onBlur={() => {
            if (!/^#[0-9a-fA-F]{6}$/.test(draft)) onDraft(value);
          }}
        />
      </div>
    </div>
  );
}

async function downloadPng(svg: string, size: number, background: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "sleet-qr.png";
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
