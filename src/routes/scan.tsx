import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/studio/wordmark";
import { Button } from "@/components/ui";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { dropRead, fetchReads, keepRead } from "@/lib/sleet/fns";
import { isHttpUrlText, frameSize, readQr } from "@/lib/sleet/read-qr";

export const Route = createFileRoute("/scan")({ component: ScanPage });

function ScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [live, setLive] = useState(false);
  const [camera, setCamera] = useState(true);
  const user = useCurrentUserState();
  const queryClient = useQueryClient();
  const history = useQuery({
    queryKey: ["reads"],
    queryFn: () => fetchReads(),
    enabled: Boolean(user.user),
  });

  useEffect(() => {
    const video = videoRef.current;
    if (!camera || !video || !navigator.mediaDevices?.getUserMedia) return;
    let stop = false;
    let stream: MediaStream | null = null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      if (stop) return;
      frame = requestAnimationFrame(tick);
      if (now - last < 150 || document.hidden) return;
      last = now;
      if (!ctx || video.readyState < 2) return;
      const size = frameSize(video.videoWidth, video.videoHeight, 480);
      if (!size.width || !size.height) return;
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      ctx.drawImage(video, 0, 0, size.width, size.height);
      const found = readQr(ctx.getImageData(0, 0, size.width, size.height).data, size.width, size.height);
      if (!found) return;
      stop = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
      setText(found);
      setNote("");
      setLive(false);
      setCamera(false);
    };
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } }).then((next) => {
      if (stop) {
        next.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = next;
      video.srcObject = next;
      void video.play().then(() => {
        if (!stop) setLive(true);
      }).catch(() => {
        if (!stop) setNote("The camera did not start.");
      });
      frame = requestAnimationFrame(tick);
    }).catch(() => {
      if (!stop) setNote("Camera permission was denied. You can still open a picture.");
    });
    return () => {
      stop = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
      video.srcObject = null;
    };
  }, [camera]);

  function onFile(file: File | undefined) {
    if (!file) return;
    setCamera(false);
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const size = frameSize(image.naturalWidth, image.naturalHeight, 960);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || !size.width || !size.height) {
        setNote("That picture could not be read.");
        URL.revokeObjectURL(url);
        return;
      }
      ctx.drawImage(image, 0, 0, size.width, size.height);
      const found = readQr(ctx.getImageData(0, 0, size.width, size.height).data, size.width, size.height);
      setText(found ?? "");
      setNote(found ? "" : "No QR code in that picture.");
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      setNote("That picture could not be opened.");
      URL.revokeObjectURL(url);
    };
    image.src = url;
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between gap-3 px-5 py-4 md:px-10">
        <Link to="/" aria-label="Sleet home"><Wordmark /></Link>
        <Link to="/app" className="inline-flex h-11 items-center text-sm text-ink-soft">Studio</Link>
      </header>
      <main className="mx-auto max-w-xl px-5 pb-16 md:px-10">
        <p className="font-mono text-xs tracking-widest text-signal">READER</p>
        <h1 className="mt-3 font-display text-4xl">Read a code here.</h1>
        <p className="mt-3 text-sm text-ink-soft">The picture stays on this device. Nothing is uploaded. A signed-in history keeps the text only.</p>
        <video ref={videoRef} className={live ? "mt-6 aspect-square w-full bg-ink object-cover" : "hidden"} muted playsInline />
        <label className="mt-4 block text-sm">
          Or open a picture
          <input
            type="file"
            accept="image/*"
            className="mt-2 block min-h-11 w-full text-sm"
            onChange={(event) => {
              onFile(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {note ? <p className="mt-3 text-sm text-danger">{note}</p> : null}
        {text ? (
          <div className="mt-6 border border-line bg-surface p-4">
            <p className="break-all font-mono text-sm">{text}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {isHttpUrlText(text) ? (
                <a href={text} className="inline-flex h-11 items-center rounded-md bg-signal px-4 text-sm font-medium text-signal-ink">Open</a>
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
                <Link to="/login" className="inline-flex h-11 items-center text-sm text-signal">Sign in to keep a history</Link>
              )}
              <Button tone="ghost" onClick={() => { setText(""); setNote(""); setCamera(true); }}>
                Scan another
              </Button>
            </div>
          </div>
        ) : null}
        {user.user ? (
          <section className="mt-8">
            <h2 className="font-medium">History</h2>
            <ul className="mt-3 divide-y divide-line border border-line bg-surface">
              {(history.data ?? []).length === 0 ? <li className="px-4 py-3 text-sm text-muted">Nothing kept yet.</li> : null}
              {(history.data ?? []).map((row) => (
                <li key={row.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <span className="min-w-0 break-all font-mono text-xs">{row.text}</span>
                  <button
                    type="button"
                    className="h-11 shrink-0 text-sm text-muted"
                    onClick={() => void dropRead({ data: row.id }).then(() => queryClient.invalidateQueries({ queryKey: ["reads"] }))}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </main>
    </div>
  );
}
