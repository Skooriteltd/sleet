import { useEffect, useState } from "react";
import { TYPE_SCENE } from "@/lib/sleet/catalog";
import { defaultDesign, type Kind } from "@/lib/sleet/model";
import { renderQrSvg } from "@/lib/sleet/qr-svg";

export function TypeMock({ kind, href }: { kind: Kind; href: string }) {
  const scene = TYPE_SCENE[kind];
  return (
    <figure className="grid gap-3 sm:grid-cols-2">
      <div className="min-w-0">
        <Carrier kind={kind} href={href} />
      </div>
      <div className="flex min-w-0 items-end">
        <div className="w-full rounded-lg border border-ink bg-surface p-4">
          <p className="font-mono text-xs tracking-widest text-muted">ON THE PHONE</p>
          <p className="mt-3 font-display text-2xl">{scene.phoneTitle}</p>
          <p className="mt-2 text-sm text-ink-soft">{scene.phoneBody}</p>
        </div>
      </div>
      <figcaption className="text-sm text-muted sm:col-span-2">
        {scene.carrier}. {scene.detail}.
      </figcaption>
    </figure>
  );
}

function Carrier({ kind, href }: { kind: Kind; href: string }) {
  const scene = TYPE_SCENE[kind];
  const qr = <MiniQr value={href} />;
  if (scene.stage === "pack") {
    return (
      <div className="flex h-full min-h-56 flex-col justify-between bg-ink p-4 text-paper">
        <div>
          <p className="font-mono text-xs tracking-widest text-signal-ink">{scene.carrier.toUpperCase()}</p>
          <p className="mt-2 font-display text-3xl">{scene.detail}</p>
        </div>
        <div className="self-end rounded-sm bg-paper p-2">{qr}</div>
      </div>
    );
  }
  if (scene.stage === "talker") {
    return (
      <div className="flex h-full min-h-56 flex-col border border-line bg-surface">
        <div className="bg-signal px-4 py-3 text-signal-ink">
          <p className="font-mono text-xs tracking-widest">{scene.carrier.toUpperCase()}</p>
          <p className="mt-1 font-display text-3xl">{scene.detail}</p>
        </div>
        <div className="flex flex-1 items-end justify-center p-4">{qr}</div>
      </div>
    );
  }
  if (scene.stage === "badge") {
    return (
      <div className="flex h-full min-h-56 flex-col items-center border border-line bg-surface px-4 py-5">
        <span className="h-4 w-4 rounded-full border border-ink" />
        <p className="mt-4 font-display text-2xl">{scene.detail}</p>
        <p className="font-mono text-xs tracking-widest text-muted">{scene.carrier.toUpperCase()}</p>
        <div className="mt-4">{qr}</div>
      </div>
    );
  }
  if (scene.stage === "devices") {
    return (
      <div className="flex h-full min-h-56 flex-col justify-between border border-line bg-surface p-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-muted">{scene.carrier.toUpperCase()}</p>
          <p className="mt-2 font-display text-3xl">{scene.detail}</p>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="border border-ink px-3 py-2">iPhone · App Store</li>
            <li className="border border-line px-3 py-2 text-ink-soft">Android · Play</li>
            <li className="border border-line px-3 py-2 text-ink-soft">Desktop · Web</li>
          </ul>
        </div>
      </div>
    );
  }
  if (scene.stage === "card") {
    return (
      <div className="flex h-full min-h-56 items-center justify-between gap-4 border border-line bg-surface p-4">
        <div>
          <p className="font-mono text-xs tracking-widest text-muted">{scene.carrier.toUpperCase()}</p>
          <p className="mt-2 font-display text-3xl">{scene.detail}</p>
        </div>
        {qr}
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-64 flex-col justify-between border border-line bg-surface p-4">
      <div>
        <p className="font-mono text-xs tracking-widest text-muted">{scene.carrier.toUpperCase()}</p>
        <p className="mt-2 font-display text-3xl">{scene.detail}</p>
      </div>
      <div className="self-start">{qr}</div>
    </div>
  );
}

function MiniQr({ value }: { value: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    let live = true;
    const design = { ...defaultDesign(), frame: "none" as const, label: "" };
    void renderQrSvg(value || "sleet", design).then((next) => {
      if (live) setSvg(next.replace(/<\?xml[^>]*>/, ""));
    });
    return () => {
      live = false;
    };
  }, [value]);
  return <div className="w-24 bg-paper [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />;
}
