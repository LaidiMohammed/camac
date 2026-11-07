"use client";

import SearchBar from "./SearchBar";
import {
  DEVICES,
  STATUS_META,
  cameraToMarkdown,
  citiesFor,
  countByStatus,
} from "@/lib/cameras";
import type { CameraFilters, CameraStatus, LabCamera } from "@/lib/types";

interface SidePanelProps {
  filters: CameraFilters;
  onChangeFilters: (next: CameraFilters) => void;
  shown: LabCamera[];
  total: number;
  selected: LabCamera | null;
  onLocate: () => void;
  onResetView: () => void;
  userPos: { lat: number; lng: number } | null;
  geoError: string | null;
  query: string;
  onQuery: (value: string) => void;
  onSearchPlace: (value: string) => void;
  placeLabel: string | null;
  placeError: string | null;
  clearPlaceResult: () => void;
}

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function Chip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-sm border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] transition-colors ${
        active
          ? "border-ink bg-ink text-paper"
          : "border-rule-strong/60 text-ink-muted hover:border-ink hover:text-ink"
      }`}
    >
      {label}
    </button>
  );
}

function FilterGroup({
  label,
  allLabel,
  options,
  value,
  onSelect,
}: {
  label: string;
  allLabel: string;
  options: Array<{ value: string; label: string }>;
  value: string;
  onSelect: (v: string) => void;
}) {
  return (
    <fieldset>
      <legend className="font-mono text-[9px] uppercase tracking-[0.2em] text-ink-muted">
        {label}
      </legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        <Chip
          label={allLabel}
          active={value === "all"}
          onClick={() => onSelect("all")}
        />
        {options.map((o) => (
          <Chip
            key={o.value}
            label={o.label}
            active={value === o.value}
            onClick={() => onSelect(o.value)}
          />
        ))}
      </div>
    </fieldset>
  );
}

function exportDossier(cam: LabCamera) {
  const blob = new Blob([cameraToMarkdown(cam)], {
    type: "text/markdown;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `camac-${cam.id.toLowerCase()}.md`;
  a.click();
  URL.revokeObjectURL(url);
}

export default function SidePanel({
  filters,
  onChangeFilters,
  shown,
  total,
  selected,
  onLocate,
  onResetView,
  userPos,
  geoError,
  query,
  onQuery,
  onSearchPlace,
  placeLabel,
  placeError,
  clearPlaceResult,
}: SidePanelProps) {
  const counts = countByStatus(shown);
  const nearest =
    userPos && shown.length > 0
      ? shown.reduce(
          (best, cam) => {
            const d = distanceKm(userPos, cam);
            return !best || d < best.d ? { cam, d } : best;
          },
          null as { cam: LabCamera; d: number } | null,
        )
      : null;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      {/* header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted">
            Field guide — OSINT
          </p>
          <h2 className="mt-1 font-display text-2xl font-black leading-[1.05] tracking-tight">
            The field map
          </h2>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={onLocate}
            aria-label="Use my location"
            title="Use my location — browser geolocation, nothing leaves your device"
            className="rounded-sm border border-rule-strong/60 p-2 text-ink transition-colors hover:border-ink hover:text-accent"
          >
            {/* only pictographic icon in the product: locate crosshair */}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <circle cx="12" cy="12" r="5.5" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" strokeLinecap="round" />
            </svg>
          </button>
          <button
            type="button"
            onClick={onResetView}
            className="font-mono text-[8px] uppercase tracking-[0.18em] text-ink-muted underline decoration-rule-strong underline-offset-4 transition-colors hover:text-ink"
          >
            Overview
          </button>
        </div>
      </div>

      {/* geo status — answers « where am I » on this map */}
      <p className="border-t border-rule pt-2 font-mono text-[9px] uppercase leading-relaxed tracking-[0.18em]">
        {userPos ? (
          <span className="text-secondary">
            Located — nearest entry{" "}
            {nearest ? `${nearest.cam.id} (${nearest.cam.city}) · ${nearest.d < 1 ? "<1" : Math.round(nearest.d)} km` : ""}
          </span>
        ) : geoError ? (
          <span className="text-open">Location unavailable — {geoError}</span>
        ) : (
          <span className="text-ink-muted">Press the crosshair to locate yourself</span>
        )}
      </p>

      {/* place & entry search */}
      <SearchBar
        query={query}
        onQuery={onQuery}
        onSearchPlace={onSearchPlace}
        placeLabel={placeLabel}
        placeError={placeError}
        clearPlaceResult={clearPlaceResult}
      />

      {/* filters */}
      <div className="flex flex-col gap-3 border-t border-rule pt-4">
        <FilterGroup
          label="Country"
          allLabel="All"
          options={[
            { value: "DZ", label: "Algeria" },
            { value: "FR", label: "France" },
          ]}
          value={filters.country}
          onSelect={(v) =>
            onChangeFilters({ ...filters, country: v as CameraFilters["country"], city: "all" })
          }
        />
        <FilterGroup
          label="Place"
          allLabel="All places"
          options={citiesFor(filters.country).map((c) => ({ value: c, label: c }))}
          value={filters.city}
          onSelect={(v) => onChangeFilters({ ...filters, city: v })}
        />
        <FilterGroup
          label="Device"
          allLabel="All devices"
          options={DEVICES.map((d) => ({ value: d, label: d }))}
          value={filters.device}
          onSelect={(v) => onChangeFilters({ ...filters, device: v })}
        />
        <FilterGroup
          label="Status"
          allLabel="All statuses"
          options={(Object.keys(STATUS_META) as CameraStatus[]).map((s) => ({
            value: s,
            label: STATUS_META[s].label,
          }))}
          value={filters.status}
          onSelect={(v) => onChangeFilters({ ...filters, status: v as CameraStatus | "all" })}
        />
      </div>

      {/* counts */}
      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ink-muted">
        {shown.length} / {total} entries —{" "}
        <span className="text-open">{counts.open} open</span> ·{" "}
        <span className="text-weak">{counts.weak} weak</span> ·{" "}
        <span className="text-secured">{counts.secured} secured</span>
      </p>

      <div className="border-t border-rule" />

      {/* dossier */}
      <div className="min-h-0 flex-1">
        {selected ? (
          <article key={selected.id} className="fade-in flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[9px] uppercase tracking-[0.25em] text-ink-muted">
                Entry {selected.id}
              </p>
              <span className="rounded-sm border border-rule-strong/60 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-ink-muted">
                {selected.source === "lab" ? "lab · fictitious" : `shodan · ${selected.indexedAt}`}
              </span>
            </div>

            <h3 className="font-display text-xl font-semibold leading-snug tracking-tight">
              {selected.device} — {selected.district}, {selected.city}
            </h3>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 font-mono text-[11px]">
              <div>
                <dt className="text-[8px] uppercase tracking-[0.2em] text-ink-muted">Lat / Lng</dt>
                <dd>{selected.lat.toFixed(4)}, {selected.lng.toFixed(4)}</dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.2em] text-ink-muted">Endpoint</dt>
                <dd>{selected.ip}:{selected.port}</dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.2em] text-ink-muted">Indexed</dt>
                <dd>{selected.indexedAt}</dd>
              </div>
              <div>
                <dt className="text-[8px] uppercase tracking-[0.2em] text-ink-muted">Source</dt>
                <dd>{selected.source === "lab" ? "lab dataset" : "Shodan"}</dd>
              </div>
            </dl>

            <p className="text-[13px] leading-snug">
              <span
                aria-hidden="true"
                className={
                  selected.status === "open"
                    ? "mr-2 text-open"
                    : selected.status === "weak"
                      ? "mr-2 text-weak"
                      : "mr-2 text-secured"
                }
              >
                {STATUS_META[selected.status].dot}
              </span>
              <span className="font-semibold">{STATUS_META[selected.status].note}</span>
            </p>

            <p className="text-[12px] italic leading-snug text-ink-muted">
              {selected.source === "lab"
                ? "Fictitious lab entry (TEST-NET range). No real device exists at these coordinates."
                : `Publicly indexed by Shodan on ${selected.indexedAt}. Default credentials reported in the public dataset.`}
            </p>

            {userPos && (
              <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-secondary">
                From you — {distanceKm(userPos, selected) < 1 ? "<1" : Math.round(distanceKm(userPos, selected))} km
              </p>
            )}

            {/* live view — honest answer to « can I see the camera? » : never */}
            <div className="border-l-2 border-rule-strong pl-3">
              <p className="font-mono text-[8px] uppercase tracking-[0.22em] text-ink-muted">
                Live view — none
              </p>
              <p className="mt-1 text-[11px] leading-snug text-ink-muted">
                Camac never displays a camera image. The dossier <em>is</em> the view — what
                was indexed, when, and how. No feed exists, ever.
              </p>
            </div>

            <button
              type="button"
              onClick={() => exportDossier(selected)}
              className="mt-1 inline-flex w-fit items-center gap-2 rounded-sm border border-ink px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-ink transition-colors hover:bg-ink hover:text-paper"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M12 3v12" strokeLinecap="round" />
                <path d="M7 11l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
                <path d="M4 21h16" strokeLinecap="round" />
              </svg>
              Export dossier (MD)
            </button>
          </article>
        ) : (
          <p className="max-w-[38ch] text-sm leading-relaxed text-ink-muted">
            No entry selected. Pick a pin on the map or a row in the index below —
            the dossier opens here.
          </p>
        )}
      </div>

      {/* permanent legal note — never hidden, never a footer */}
      <p className="mt-auto border-l-2 border-accent pl-3 font-mono text-[9px] leading-relaxed tracking-[0.06em] text-ink-muted">
        Data shown is from public OSINT sources or a fictitious lab dataset. No device is
        accessed, scanned, or interacted with by this tool.
      </p>
    </div>
  );
}
