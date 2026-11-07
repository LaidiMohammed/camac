"use client";

import { useEffect, useMemo, useRef } from "react";
import L from "leaflet";
import { entryNumeral, STATUS_META } from "@/lib/cameras";
import type { LabCamera } from "@/lib/types";

export interface MapFocus {
  lat: number;
  lng: number;
  zoom: number;
  nonce: number;
}

export interface UserPoint {
  lat: number;
  lng: number;
}

interface MapViewProps {
  cameras: LabCamera[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  focus: MapFocus | null;
  userPos: UserPoint | null;
}

function pickStep(zoom: number): number {
  if (zoom < 6) return 2;
  if (zoom < 8) return 1;
  if (zoom < 10) return 0.5;
  return 0.25;
}

function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export default function MapView({ cameras, selectedId, onSelect, focus, userPos }: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const userLayerRef = useRef<L.LayerGroup | null>(null);
  const detailLayerRef = useRef<L.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  /* init map once */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [33, 2.2],
      zoom: 4,
      scrollWheelZoom: false,
      zoomControl: true,
    });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    /* graticule — 0.5px rules drawn on an SVG, always visible */
    const container = map.getContainer();
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute(
      "style",
      "position:absolute;top:0;left:0;z-index:450;pointer-events:none;overflow:hidden;",
    );
    container.appendChild(svg);

    const draw = () => {
      const size = map.getSize();
      const bounds = map.getBounds();
      const step = pickStep(map.getZoom());
      svg.setAttribute("width", String(size.x));
      svg.setAttribute("height", String(size.y));
      svg.style.width = `${size.x}px`;
      svg.style.height = `${size.y}px`;
      let html = "";
      const west = Math.floor(bounds.getWest() / step) * step;
      for (let lng = west; lng <= bounds.getEast(); lng += step) {
        const x = map.latLngToContainerPoint([0, lng]).x;
        html += `<line x1="${x}" y1="0" x2="${x}" y2="${size.y}" stroke="#b8ae99" stroke-width="0.5" stroke-opacity="0.75" stroke-dasharray="1 3"/>`;
      }
      const south = Math.floor(bounds.getSouth() / step) * step;
      for (let lat = south; lat <= bounds.getNorth(); lat += step) {
        const y = map.latLngToContainerPoint([lat, 0]).y;
        html += `<line x1="0" y1="${y}" x2="${size.x}" y2="${y}" stroke="#b8ae99" stroke-width="0.5" stroke-opacity="0.75" stroke-dasharray="1 3"/>`;
      }
      svg.innerHTML = html;
    };
    map.on("move zoom viewreset resize", draw);
    draw();

    layerRef.current = L.layerGroup().addTo(map);
    detailLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.off("move zoom viewreset resize", draw);
      svg.remove();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      userLayerRef.current = null;
      detailLayerRef.current = null;
    };
  }, []);

  /* rebuild pins when the filtered set / selection changes */
  useEffect(() => {
    const layer = layerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    cameras.forEach((cam, i) => {
      const selected = cam.id === selectedId;
      const delay = i < 20 ? i * 30 : 0;
      const icon = L.divIcon({
        className: "",
        html: `<span class="camac-pin ${cam.status}${selected ? " selected" : ""}" style="--d:${delay}ms" aria-hidden="true">${entryNumeral(cam.id)}</span>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15],
      });
      const marker = L.marker([cam.lat, cam.lng], {
        icon,
        title: `${cam.id} — ${cam.device} · ${cam.district}, ${cam.city} (${STATUS_META[cam.status].label})`,
        keyboard: true,
      });
      marker.on("click", () => onSelectRef.current(cam.id));
      marker.addTo(layer);
    });
  }, [cameras, selectedId]);

  /* distance rings around the selected entry + « you » to entry line — never anything else moves */
  useEffect(() => {
    const layer = detailLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    const sel = cameras.find((c) => c.id === selectedId);
    if (!sel) return;

    for (const km of [1, 5, 10]) {
      L.circle([sel.lat, sel.lng], {
        radius: km * 1000,
        color: "#b8ae99",
        weight: 1,
        opacity: 0.9,
        dashArray: "4 6",
        fillOpacity: 0,
      }).addTo(layer);
      // small label at the top edge of the ring
      const deg = (km * 1000) / 111_320; // 1 degree latitude ≈ 111.32 km
      L.marker([sel.lat + deg, sel.lng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "",
          html: `<span class="ring-label">${km} km</span>`,
          iconSize: [44, 16],
          iconAnchor: [22, 8],
        }),
      }).addTo(layer);
    }

    if (userPos) {
      const d = haversineKm(userPos, sel);
      const line = L.polyline(
        [
          [userPos.lat, userPos.lng],
          [sel.lat, sel.lng],
        ],
        { color: "#3B5A6B", weight: 2, dashArray: "6 6", opacity: 0.9 },
      );
      line.addTo(layer);
      const midLat = (userPos.lat + sel.lat) / 2;
      const midLng = (userPos.lng + sel.lng) / 2;
      L.marker([midLat, midLng], {
        interactive: false,
        keyboard: false,
        icon: L.divIcon({
          className: "",
          html: `<span class="ring-label ring-label--accent">${d < 1 ? "<1" : Math.round(d)} km</span>`,
          iconSize: [52, 16],
          iconAnchor: [26, 8],
        }),
      }).addTo(layer);
    }
  }, [cameras, selectedId, userPos]);

  /* user position marker — browser geolocation, never transmitted anywhere */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userLayerRef.current) {
      userLayerRef.current.remove();
      userLayerRef.current = null;
    }
    if (!userPos) return;
    const icon = L.divIcon({
      className: "",
      html: '<span class="camac-you" aria-hidden="true"><span class="camac-you-dot"></span></span>',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
    const marker = L.marker([userPos.lat, userPos.lng], {
      icon,
      interactive: false,
      keyboard: false,
      title: "You (browser geolocation)",
    });
    const halo = L.circle([userPos.lat, userPos.lng], {
      radius: 250,
      color: "#3B5A6B",
      weight: 1,
      opacity: 0.65,
      fillColor: "#3B5A6B",
      fillOpacity: 0.08,
    });
    userLayerRef.current = L.layerGroup([marker, halo]).addTo(map);
  }, [userPos]);

  /* external focus requests (recenter) */
  useEffect(() => {
    if (!focus || !mapRef.current) return;
    mapRef.current.setView([focus.lat, focus.lng], focus.zoom, { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.nonce]);

  return <div ref={containerRef} className="absolute inset-0" aria-label="Map of indexed cameras" />;
}
