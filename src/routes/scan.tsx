import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/studio/wordmark";
import { Button } from "@/components/ui";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { dropRead, fetchReads, keepRead } from "@/lib/sleet/fns";
import {
  detectNative,
  frameSize,
  isHttpUrlText,
  nativeDetector,
  readQr,
  readQrCameraRecovery,
  readQrEnhanced,
} from "@/lib/sleet/read-qr";

export const Route = createFileRoute("/scan")({ component: ScanPage });

type Facing = "environment" | "user";

/** Largest edge kept for a picture decode. Bigger pictures are scaled down once, on the device. */
const PICTURE_MAX_EDGE = 2400;

const PASS_LABELS: Record<string, string> = {
  native: "Read directly.",
  direct: "Read directly.",
  scaled: "Read after resizing.",
  contrast: "Read after boosting contrast.",
  sharpen: "Read after sharpening a soft picture.",
  "sharpen-strong": "Read after sharpening a soft picture.",
};

function passLabel(pass: string): string {
  if (PASS_LABELS[pass]) return PASS_LABELS[pass];
  if (pass.startsWith("crop")) return "Read from part of the picture.";
  if (pass.includes("adaptive") || pass.includes("otsu"))
    return "Read after correcting light and blur.";
  if (pass.includes("sharpen")) return "Read after sharpening a blurred picture.";
  return "Read.";
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

async function loadBitmap(
  file: Blob,
): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Fall back to an <img> element below.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

function ScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [how, setHow] = useState("");
  const [note, setNote] = useState("");
  const [live, setLive] = useState(false);
  const [camera, setCamera] = useState(true);
  const [paused, setPaused] = useState(false);
  const [facing, setFacing] = useState<Facing>("environment");
  const [canSwitch, setCanSwitch] = useState(false);
  const [decoding, setDecoding] = useState(false);
  const [dragging, setDragging] = useState(false);
  const pausedRef = useRef(false);
  const decodeSeq = useRef(0);
  const user = useCurrentUserState();
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ["reads"],
    queryFn: () => fetchReads(),
    enabled: Boolean(user.user),
  });

  const showResult = useCallback((found: string, pass: string) => {
    setText(found);
    setHow(passLabel(pass));
    setNote("");
    setLive(false);
    setCamera(false);
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const video = videoRef.current;
    if (!camera || !video) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNote("This browser cannot open a camera. Open, paste, or drop a picture instead.");
      return;
    }
    let stop = false;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let frame = 0;
    let last = 0;
    let seen = 0;
    let nativeBusy = false;
    const finish = (found: string, pass: string) => {
      if (stop) return;
      stop = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      showResult(found, pass);
    };
    const tick = (now: number) => {
      if (stop) return;
      frame = requestAnimationFrame(tick);
      if (now - last < 150 || document.hidden || pausedRef.current) return;
      last = now;
      if (!ctx || video.readyState < 2) return;
      const size = frameSize(video.videoWidth, video.videoHeight, 480);
      if (!size.width || !size.height) return;
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      ctx.drawImage(video, 0, 0, size.width, size.height);
      seen += 1;
      const pixels = ctx.getImageData(0, 0, size.width, size.height);
      // Fast path on every frame, including light-on-dark codes.
      let found = readQr(pixels.data, size.width, size.height);
      // Every third frame, a light contrast and sharpen pass for soft focus.
      if (!found && seen % 3 === 0) {
        found = readQrCameraRecovery({ data: pixels.data, width: size.width, height: size.height });
      }
      if (found) {
        finish(found, "direct");
        return;
      }
      if (!nativeBusy && nativeDetector()) {
        nativeBusy = true;
        void detectNative(canvas)
          .then((native) => {
            if (native && !pausedRef.current) finish(native, "native");
          })
          .finally(() => {
            nativeBusy = false;
          });
      }
    };
    void navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: facing } }, audio: false })
      .then((next) => {
        if (stop) {
          next.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = next;
        video.srcObject = next;
        void video
          .play()
          .then(() => {
            if (!stop) setLive(true);
          })
          .catch(() => {
            if (!stop) setNote("The camera did not start.");
          });
        void navigator.mediaDevices
          .enumerateDevices?.()
          .then((devices) => {
            if (!stop)
              setCanSwitch(devices.filter((device) => device.kind === "videoinput").length > 1);
          })
          .catch(() => undefined);
        frame = requestAnimationFrame(tick);
      })
      .catch((error: unknown) => {
        if (stop) return;
        const name = error instanceof DOMException ? error.name : "";
        setNote(
          name === "NotFoundError" || name === "OverconstrainedError"
            ? "No camera was found. Open, paste, or drop a picture instead."
            : "Camera permission was denied. You can still open, paste, or drop a picture.",
        );
      });
    return () => {
      stop = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      setLive(false);
    };
  }, [camera, facing, showResult]);

  const decodePicture = useCallback(
    async (file: Blob | undefined | null) => {
      if (!file) return;
      if (file.type && !file.type.startsWith("image/")) {
        setNote("That file is not a picture.");
        return;
      }
      const seq = ++decodeSeq.current;
      setCamera(false);
      setText("");
      setHow("");
      setNote("");
      setDecoding(true);
      // Let "Decoding…" paint before the heavier recovery passes run.
      await nextPaint();
      try {
        const bitmap = await loadBitmap(file);
        const size = frameSize(bitmap.width, bitmap.height, PICTURE_MAX_EDGE);
        const canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx || !size.width || !size.height) {
          bitmap.close();
          if (seq === decodeSeq.current) setNote("That picture could not be read.");
          return;
        }
        ctx.drawImage(bitmap.source, 0, 0, size.width, size.height);
        bitmap.close();
        const pixels = ctx.getImageData(0, 0, size.width, size.height);
        const hit = await readQrEnhanced(
          { data: pixels.data, width: size.width, height: size.height },
          { source: canvas },
        );
        if (seq !== decodeSeq.current) return;
        if (hit) showResult(hit.text, hit.pass);
        else setNote("No QR code found in that picture, even after blur and contrast recovery.");
      } catch {
        if (seq === decodeSeq.current) setNote("That picture could not be opened.");
      } finally {
        if (seq === decodeSeq.current) setDecoding(false);
      }
    },
    [showResult],
  );

  // Paste a screenshot straight into the page with Ctrl+V or Cmd+V.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = Array.from(event.clipboardData?.items ?? []);
      const image = items.find((item) => item.kind === "file" && item.type.startsWith("image/"));
      const file =
        image?.getAsFile() ??
        Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"));
      if (!file) return;
      event.preventDefault();
      void decodePicture(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [decodePicture]);

  // Drop a picture anywhere on the page.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");
    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const file =
        Array.from(event.dataTransfer?.files ?? []).find((f) => f.type.startsWith("image/")) ??
        event.dataTransfer?.files?.[0];
      void decodePicture(file);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragover", onOver);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [decodePicture]);

  function scanAgain() {
    decodeSeq.current += 1;
    setText("");
    setHow("");
    setNote("");
    setDecoding(false);
    setPaused(false);
    setCamera(true);
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between gap-3 px-5 py-4 md:px-10">
        <Link to="/" aria-label="Sleet home">
          <Wordmark />
        </Link>
        <Link to="/app" className="inline-flex h-11 items-center text-sm text-ink-soft">
          Studio
        </Link>
      </header>
      <main className="mx-auto max-w-xl px-5 pb-16 md:px-10">
        <p className="font-mono text-xs tracking-widest text-signal">READER</p>
        <h1 className="mt-3 font-display text-4xl">Read a code here.</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Use your camera, or open, paste, or drop a picture or screenshot. Blurred, dim, and
          light-on-dark codes are recovered on this device. Nothing is uploaded. A signed-in history
          keeps the text only.
        </p>

        <div className="relative mt-6">
          <video
            ref={videoRef}
            className={camera ? "aspect-square w-full bg-ink object-cover" : "hidden"}
            muted
            playsInline
            aria-label="Camera preview"
          />
          {camera && paused ? (
            <p className="absolute inset-x-0 bottom-3 text-center text-sm text-paper">Paused</p>
          ) : null}
        </div>
        {camera ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button tone="ghost" onClick={() => setPaused((value) => !value)} disabled={!live}>
              {paused ? "Resume" : "Pause"}
            </Button>
            {canSwitch ? (
              <Button
                tone="ghost"
                onClick={() => {
                  setPaused(false);
                  setFacing((value) => (value === "environment" ? "user" : "environment"));
                }}
              >
                {facing === "environment" ? "Use front camera" : "Use rear camera"}
              </Button>
            ) : null}
          </div>
        ) : null}

        <div
          className={`mt-4 border border-dashed p-4 transition-colors ${dragging ? "border-signal bg-signal-soft" : "border-line bg-surface"}`}
        >
          <p className="text-sm font-medium">Open a picture or screenshot</p>
          <p className="mt-1 text-sm text-ink-soft">
            Drop it here, paste it with Ctrl+V or Cmd+V, or choose a file.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label="Choose a picture"
            onChange={(event) => {
              void decodePicture(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button tone="ink" onClick={() => fileRef.current?.click()} disabled={decoding}>
              Choose a picture
            </Button>
            {!camera && !text ? (
              <Button tone="ghost" onClick={scanAgain}>
                Use camera
              </Button>
            ) : null}
          </div>
        </div>

        {decoding ? (
          <p className="mt-3 text-sm text-ink-soft" role="status" aria-live="polite">
            Decoding… checking for blur, low contrast, and small codes.
          </p>
        ) : null}
        {note ? (
          <p className="mt-3 text-sm text-danger" role="status">
            {note}
          </p>
        ) : null}
        {text ? (
          <div className="mt-6 border border-line bg-surface p-4">
            <p className="break-all font-mono text-sm">{text}</p>
            {how ? <p className="mt-2 text-xs text-muted">{how}</p> : null}
            <div className="mt-4 flex flex-wrap gap-2">
              {isHttpUrlText(text) ? (
                <a
                  href={text}
                  className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink"
                >
                  Open
                </a>
              ) : null}
              {user.user ? (
                <Button
                  tone="ink"
                  onClick={() => {
                    void keepRead({ data: text }).then(async (result) => {
                      if ("error" in result && result.error) {
                        setNote(result.error);
                        return;
                      }
                      await queryClient.invalidateQueries({ queryKey: ["reads"] });
                    });
                  }}
                >
                  Keep
                </Button>
              ) : (
                <Link to="/login" className="inline-flex h-11 items-center text-sm text-signal">
                  Sign in to keep a history
                </Link>
              )}
              <Button tone="ghost" onClick={scanAgain}>
                Scan another
              </Button>
            </div>
          </div>
        ) : null}
        {user.user ? (
          <section className="mt-8">
            <h2 className="font-medium">History</h2>
            <ul className="mt-3 divide-y divide-line border border-line bg-surface">
              {(history.data ?? []).length === 0 ? (
                <li className="px-4 py-3 text-sm text-muted">Nothing kept yet.</li>
              ) : null}
              {(history.data ?? []).map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 break-all font-mono text-xs">{row.text}</span>
                  <button
                    type="button"
                    className="h-11 shrink-0 text-sm text-muted"
                    onClick={() =>
                      void dropRead({ data: row.id }).then(() =>
                        queryClient.invalidateQueries({ queryKey: ["reads"] }),
                      )
                    }
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
      {dragging ? (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-ink/40">
          <p className="border border-line bg-surface px-6 py-4 text-sm font-medium">
            Drop the picture to read its QR code
          </p>
        </div>
      ) : null}
    </div>
  );
}
