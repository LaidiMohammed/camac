"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import SidePanel from "./SidePanel";
import FindingsList from "./FindingsList";
import { DEFAULT_FILTERS, type CameraFilters, type LabCamera } from "@/lib/types";
import { filterCameras } from "@/lib/cameras";
import type { MapFocus } from "./MapView";

const MapView = dynamic(() => import("./MapView"), { ssr: false });

export default function AtlasExplorer({ cameras }: { cameras: LabCamera[] }) {
  const [filters, setFilters] = useState<CameraFilters>(DEFAULT_FILTERS);
  const [selectedId, setSelectedId] = useState<string | null>(cameras[0]?.id ?? null);
  const [focus, setFocus] = useState<MapFocus | null>(null);

  const filtered = useMemo(() => filterCameras(cameras, filters), [cameras, filters]);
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

  const recenter = () => {
    setFocus({
      lat: selected?.lat ?? 46.7,
      lng: selected?.lng ?? 2.35,
      zoom: selected ? 12 : 6,
      nonce: Date.now(),
    });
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
              onRecenter={recenter}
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
