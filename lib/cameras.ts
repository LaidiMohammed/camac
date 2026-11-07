import rawCameras from "@/data/lab-cameras.json";
import type { CameraFilters, CameraStatus, LabCamera } from "./types";

export const CAMERAS: LabCamera[] = rawCameras as LabCamera[];

/** Top-level city chips per country — district detail lives in search + dossier. */
export const TOP_CITIES: Record<"FR" | "DZ", string[]> = {
  FR: ["Paris", "Lyon", "Marseille", "Lille", "Nantes", "Toulouse"],
  DZ: ["Alger", "Oran", "Constantine", "Annaba", "Béjaïa", "Blida", "Sétif", "Tlemcen"],
};

export function citiesFor(country: CameraFilters["country"]): string[] {
  if (country === "all")
    return [...TOP_CITIES.FR, ...TOP_CITIES.DZ].sort((a, b) => a.localeCompare(b, "fr"));
  return TOP_CITIES[country];
}

export const DEVICES = [...new Set(CAMERAS.map((c) => c.device))].sort();
export const SOURCES: Array<"lab" | "shodan"> = ["lab", "shodan"];

export const STATUS_META: Record<
  CameraStatus,
  { label: string; dot: string; note: string }
> = {
  open: { label: "Open", dot: "●", note: "open — default credentials" },
  weak: { label: "Weak", dot: "◐", note: "weak credentials" },
  secured: { label: "Secured", dot: "○", note: "secured / auth required" },
};

export function filterCameras(cameras: LabCamera[], f: CameraFilters): LabCamera[] {
  return cameras.filter(
    (c) =>
      (f.country === "all" || c.country === f.country) &&
      (f.city === "all" || c.city === f.city) &&
      (f.device === "all" || c.device === f.device) &&
      (f.status === "all" || c.status === f.status) &&
      (f.source === "all" || c.source === f.source),
  );
}

export function countByStatus(cameras: LabCamera[]): Record<CameraStatus, number> {
  return {
    open: cameras.filter((c) => c.status === "open").length,
    weak: cameras.filter((c) => c.status === "weak").length,
    secured: cameras.filter((c) => c.status === "secured").length,
  };
}

export function entryNumeral(id: string): string {
  return id.replace(/^AT-0*/, "");
}

export function cameraToMarkdown(cam: LabCamera): string {
  const status = STATUS_META[cam.status];
  return `# CAMAC — Entry ${cam.id}

**Device:** ${cam.device}
**Location:** ${cam.district}, ${cam.city}
**Coordinates:** ${cam.lat.toFixed(4)}, ${cam.lng.toFixed(4)}
**Endpoint:** ${cam.ip}:${cam.port}
**Status:** ${status.label} — ${status.note}
**Indexed:** ${cam.indexedAt}
**Source:** ${cam.source === "lab" ? "fictitious lab dataset (TEST-NET range — no real device exists)" : "Shodan (public index)"}

> Camac maps indexed public data (or a fictitious lab dataset). No device is accessed, scanned, or interacted with by this tool.

Method note: ${
    cam.source === "lab"
      ? "Fictitious lab entry for training and demonstration purposes."
      : `Publicly indexed by ${cam.source}. Default credentials reported in the public dataset.`
  }
`;
}
