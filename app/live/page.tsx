"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Hls from "hls.js";

/**
 * CAMAC — live lab view.
 *
 * Affiche un flux HLS (HTTP) — typiquement MediaMTX local converti depuis
 * un flux RTSP de laboratoire. Aucun RTSP depuis le navigateur/Vercel :
 * Vercel n'a accès ni aux réseaux locaux, ni au RTSP non-TLS, et les
 * caméras publiques n'exposent pas ONVIF/RTSP sur Internet.
 *
 * Portée stricte : caméra de laboratoire que vous contrôlez, ou flux de
 * test (ffmpeg testsrc). Ce n'est jamais une caméra tierce.
 */

const ENV_HLS_URL = (process.env.NEXT_PUBLIC_HLS_URL ?? "").trim();

type Status = "idle" | "loading" | "ready" | "error";

export default function LivePage() {
  const [inputUrl, setInputUrl] = useState(ENV_HLS_URL);
  const [activeUrl, setActiveUrl] = useState(ENV_HLS_URL);
  const [status, setStatus] = useState<Status>(ENV_HLS_URL ? "loading" : "idle");
  const [detail, setDetail] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeUrl) return;

    setStatus("loading");
    setDetail(null);

    const onReady = () => setStatus("ready");
    const onFatal = (message: string) => {
      setStatus("error");
      setDetail(message);
    };
    const onNativeError = () =>
      onFatal("Flux indisponible. Vérifiez que MediaMTX et le tunnel sont actifs.");

    video.addEventListener("loadeddata", onReady);
    video.addEventListener("error", onNativeError);

    // HLS.js d'abord (tous les navigateurs modernes sauf old Safari/iOS) ;
    // certains moteurs (Electron Chromium) répondent "maybe" à canPlayType
    // mais ne jouent pas le HLS nativement — d'où l'ordre volontaire.
    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxLiveSyncPlaybackRate: 1.5,
      });
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        void video.play().catch(() => undefined);
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) {
          onFatal(
            `Flux indisponible (${data.type} · ${data.details}). ` +
              "Vérifiez que MediaMTX et le tunnel sont actifs."
          );
          hls.destroy();
        }
      });
      hls.loadSource(activeUrl);
      hls.attachMedia(video);
      return () => {
        video.removeEventListener("loadeddata", onReady);
        video.removeEventListener("error", onNativeError);
        hls.destroy();
        video.removeAttribute("src");
        video.load();
      };
    }

    // Fallback : lecture HLS native (Safari / iOS)
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = activeUrl;
      void video.play().catch(() => undefined);
      return () => {
        video.removeEventListener("loadeddata", onReady);
        video.removeEventListener("error", onNativeError);
        video.removeAttribute("src");
        video.load();
      };
    }

    onFatal("HLS n'est pas supporté par ce navigateur.");
    return () => {
      video.removeEventListener("loadeddata", onReady);
      video.removeEventListener("error", onNativeError);
    };
  }, [activeUrl]);

  const loadUrl = useCallback(() => {
    const trimmed = inputUrl.trim();
    if (!trimmed) return;
    setActiveUrl(trimmed);
  }, [inputUrl]);

  return (
    <main>
      {/* masthead (identique à la page d'accueil) */}
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center justify-between px-6">
          <a href="/" className="flex items-baseline gap-3">
            <span className="font-display text-3xl font-black leading-none tracking-tight">
              CAMAC<span className="text-accent">.</span>
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted sm:inline">
              OSINT &middot; live lab stream
            </span>
          </a>
          <nav className="flex items-center gap-6 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
            <a href="/" className="transition-colors hover:text-ink">
              &larr; Back to the map
            </a>
          </nav>
        </div>
      </header>

      <section className="mx-auto w-full max-w-[1400px] px-6 py-12 lg:py-16">
        <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-accent">
          Field guide — Live (lab)
        </p>
        <h1 className="mt-3 font-display text-5xl font-black leading-[1.02] tracking-tight md:text-6xl">
          A camera you control.
        </h1>
        <p className="mt-4 max-w-[58ch] text-lg leading-relaxed text-ink">
          This page plays an HLS stream served by a MediaMTX instance you
          run yourself (lab). It never shows a third-party device,
          never accesses anything, and never receives RTSP directly.
        </p>

        <div className="mt-10 grid gap-8 lg:grid-cols-12">
          {/* Lecteur */}
          <div className="lg:col-span-8">
            <div className="relative aspect-video w-full overflow-hidden border border-rule bg-ink">
              <video
                ref={videoRef}
                className="absolute inset-0 h-full w-full object-contain"
                controls
                muted
                autoPlay
                playsInline
                aria-label="Lab live stream (HLS)"
              />
              {status !== "ready" && (
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                  {status === "idle" && (
                    <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-paper/80">
                      No stream configured. Paste an HLS URL below.
                    </p>
                  )}
                  {status === "loading" && (
                    <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-paper/80">
                      Connecting to stream…
                    </p>
                  )}
                  {status === "error" && (
                    <>
                      <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">
                        Stream unavailable
                      </p>
                      <p className="max-w-[42ch] text-sm leading-relaxed text-paper/80">
                        {detail ??
                          "Flux indisponible. Vérifiez que MediaMTX et le tunnel sont actifs."}
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
            <p className="mt-3 font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
              HLS · ~2–10 s latency · Lab feed · Not a real camera · Press
              unmute to hear
            </p>
          </div>

          {/* Contrôles / info */}
          <aside className="lg:col-span-4">
            <div className="border border-rule p-5">
              <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted">
                HLS source
              </p>
              <label
                htmlFor="hls-url"
                className="mt-3 block font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted"
              >
                Stream URL (.m3u8)
              </label>
              <input
                id="hls-url"
                type="url"
                value={inputUrl}
                onChange={(event) => setInputUrl(event.target.value)}
                placeholder="https://….trycloudflare.com/mystream/index.m3u8"
                className="mt-1 w-full border border-rule bg-transparent px-3 py-2 font-mono text-xs text-ink outline-none focus:border-accent"
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
              />
              <button
                type="button"
                onClick={loadUrl}
                className="mt-3 w-full border border-ink px-3 py-2 font-mono text-[10px] uppercase tracking-[0.25em] text-paper transition-colors hover:border-accent hover:bg-accent"
              >
                Load stream
              </button>

              <dl className="mt-6 space-y-3 border-t border-rule pt-5 text-sm">
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
                    Env default
                  </dt>
                  <dd className="font-mono text-[10px] text-ink">
                    {ENV_HLS_URL ? "configured" : "none"}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
                    Status
                  </dt>
                  <dd
                    className={`font-mono text-[10px] uppercase tracking-[0.2em] ${
                      status === "ready"
                        ? "text-accent"
                        : status === "error"
                          ? "text-accent"
                          : "text-ink-muted"
                    }`}
                  >
                    {status}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-5 border border-rule p-5 text-sm leading-relaxed text-ink-muted">
              <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted">
                Scope &amp; legality
              </p>
              <p className="mt-2">
                Le flux doit provenir d&apos;un appareil que vous contrôlez
                (labo isolé). L&apos;URL publique d&apos;un tunnel ne doit
                jamais être exposée à des destinataires non autorisés :
                un flux vidéo de personnes relève du RGPD. Fermez le tunnel
                (Ctrl+C) dès la fin de la démonstration.
              </p>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}
