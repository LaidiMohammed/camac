import AtlasExplorer from "@/components/AtlasExplorer";
import { CAMERAS } from "@/lib/cameras";

const LEGAL_NOTE =
  "Data shown is from public OSINT sources or a fictitious lab dataset. No device is accessed, scanned, or interacted with by this tool.";

export default function Home() {
  return (
    <main>
      {/* masthead */}
      <header className="border-b border-rule">
        <div className="mx-auto flex h-16 w-full max-w-[1400px] items-center justify-between px-6">
          <a href="/" className="flex items-baseline gap-3">
            <span className="font-display text-3xl font-black leading-none tracking-tight">
              CAMAC<span className="text-accent">.</span>
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted sm:inline">
              OSINT &middot; public data &middot; France &amp; Algeria
            </span>
          </a>
          <nav className="flex items-center gap-6 font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
            <a href="#method" className="transition-colors hover:text-ink">Method</a>
            <a href="#index" className="transition-colors hover:text-ink">Index</a>
          </nav>
        </div>
      </header>

      {/* WHAT THIS MAP IS — the ethical framing, shipped as design */}
      <section id="method" className="border-b border-rule">
        <div className="mx-auto grid w-full max-w-[1400px] gap-10 px-6 py-14 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-4">
            <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted">
              Field guide — OSINT
            </p>
            <h1 className="mt-3 font-display text-5xl font-black leading-[1.02] tracking-tight md:text-6xl">
              Exposed cameras, mapped.
            </h1>
            <p className="mt-5 max-w-[52ch] text-lg leading-relaxed text-ink">
              A field guide to what is already public: publicly indexed IP cameras, mapped — in France and Algeria, and nowhere else.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-3 lg:col-span-8">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">01 — What OSINT is</p>
              <h2 className="mt-2 font-display text-lg font-semibold tracking-tight">
                Open-source intelligence
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Search engines, public registries and open datasets make some devices
                visible to anyone who looks. OSINT indexes that visibility. It does not
                create it, and it does not use it to connect to anything.
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">02 — Legality &amp; method</p>
              <h2 className="mt-2 font-display text-lg font-semibold tracking-tight">
                Public or fictitious, sourced
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Every entry is dated, sourced and labeled. The default dataset is a
                fictitious lab (TEST-NET ranges — no real device exists). An optional
                Shodan free-tier key can index real public data; it is never on by
                default and never scraped.
              </p>
            </div>
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-accent">03 — What Camac does not do</p>
              <h2 className="mt-2 font-display text-lg font-semibold tracking-tight">
                It does not knock
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                Camac never accesses, scans, authenticates to or interacts with any
                device. No stream is shown. No credential is tried. The map shows what
                has already been seen — nothing more.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* interactive map + side panel + index */}
      <AtlasExplorer cameras={CAMERAS} />

      {/* colophon */}
      <footer className="border-t border-rule">
        <div className="mx-auto flex w-full max-w-[1400px] flex-wrap items-baseline justify-between gap-4 px-6 py-8">
          <p className="max-w-[70ch] font-mono text-[9px] leading-relaxed tracking-[0.06em] text-ink-muted">
            {LEGAL_NOTE}
          </p>
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
            CAMAC — module C · Security Suite · Leaflet + OpenStreetMap · CARTO Positron · Search by Nominatim © OSM
          </p>
        </div>
      </footer>
    </main>
  );
}
