"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import SidePanel from "./SidePanel";
import FindingsList from "./FindingsList";
import { DEFAULT_FILTERS, type CameraFilters, type LabCamera } from "@/lib/types";
import { filterCameras } from "@/lib/cameras";
import { geocodePlace } from "@/lib/geocode";
import type { MapFocus, UserPoint } from "./MapView";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

export default function AtlasExplorer({ cameras }: { cameras: LabCamera[] }) {
  const [filters, setFilters] = useState<CameraFilters>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(cameras[0]?.id ?? null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [userPos, setUserPos] = useState<UserPoint | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [placeLabel, setPlaceLabel] = useState<string | null>(null);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const queryNorm = query.trim().toLowerCase();
  const matchesQuery = (c: LabCamera) =>
    !queryNorm ||
    [c.id, c.city, c.district, c.device, c.status, c.source].some((v) =>
      v.toLowerCase().includes(queryNorm),
    );
  const filtered = useMemo(
    () => filterCameras(cameras, filters).filter(matchesQuery),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cameras, filters, query],
  );
  const selected = useMemo(
    () => filtered.find((c) => c.id === selectedId) ?? cameras.find((c) => c.id === selectedId) ?? null,
    [filtered, cameras, selectedId],
  );

  /* Escape clears the selection */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const resetView = () =>
    setFocus({ lat: 33, lng: 2.2, zoom: 4, nonce: Date.now() });

  /* auto-zoom when the country filter changes */
  useEffect(() => {
    if (filters.country === "DZ") setFocus({ lat: 27.5, lng: 2.6, zoom: 5, nonce: Date.now() });
    else if (filters.country === "FR") setFocus({ lat: 46.7, lng: 2.35, zoom: 6, nonce: Date.now() });
    else setFocus({ lat: 38, lng: 2.2, zoom: 4, nonce: Date.now() });
  }, [filters.country]);

  const locate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError("Geolocation unavailable in this browser");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(p);
        setGeoError(null);
        setFocus({ ...p, zoom: 12, nonce: Date.now() });
      },
      (err) =>
        setGeoError(
          err.code === 1
            ? "Location permission denied"
            : "Location unavailable",
        ),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  };

  const searchPlace = async (value: string) => {
    setPlaceError(null);
    setPlaceLabel(null);
    const hit = await geocodePlace(value);
    if (!hit) {
      setPlaceError("No place found");
      return;
    }
    setPlaceLabel(hit.label);
    setFocus({ lat: hit.lat, lng: hit.lng, zoom: 12, nonce: Date.now() });
  };

  const selectAndFocus = (id: string) => {
    setSelectedId(id);
    const cam = cameras.find((c) => c.id === id);
    if (cam) setFocus({ lat: cam.lat, lng: cam.lng, zoom: 12, nonce: Date.now() });
  };

  return (
    <>
      {/* the map experience — full-bleed canvas + editorial left panel */}
      <section aria-label="Interactive OSINT map" className="relative border-y border-rule">
        <div className="relative h-[78vh] min-h-[600px] w-full overflow-hidden">
          <MapView
            cameras={filtered}
            selectedId={selectedId}
            onSelect={setSelectedId}
            focus={focus}
            userPos={userPos}
          />
          <aside
            className="absolute bottom-0 left-0 top-0 z-[500] w-full border-r border-rule bg-paper sm:w-[380px]"
            aria-label="Filters and dossier panel"
          >
            <SidePanel
              filters={filters}
              onChangeFilters={setFilters}
              shown={filtered}
              total={cameras.length}
              selected={selected}
              onLocate={locate}
              onResetView={resetView}
              userPos={userPos}
              geoError={geoError}
              query={query}
              onQuery={setQuery}
              onSearchPlace={searchPlace}
              placeLabel={placeLabel}
              placeError={placeError}
              clearPlaceResult={() => {
                setPlaceLabel(null);
                setPlaceError(null);
              }}
            />
          </aside>
        </div>
      </section>

      {/* the index — accessible equivalent of the map */}
      <section id="index" className="mx-auto w-full max-w-[1400px] px-6 py-14">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-3xl font-black tracking-tight md:text-4xl">
            Index — every entry, listed.
          </h2>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-ink-muted">
            Tab to navigate · Enter opens a dossier · Esc clears
          </p>
        </div>
        <div className="mt-6">
          <FindingsList cameras={filtered} selectedId={selectedId} onSelect={selectAndFocus} />
        </div>
      </section>
    </>
  );
}
