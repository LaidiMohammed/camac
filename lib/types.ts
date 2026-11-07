export type CameraStatus = "open" | "weak" | "secured";
export type CameraSource = "lab" | "shodan";

export interface LabCamera {
  id: string;
  city: string;
  district: string;
  lat: number;
  lng: number;
  ip: string;
  port: number;
  device: string;
  status: CameraStatus;
  indexedAt: string; // ISO date, YYYY-MM-DD
  source: CameraSource;
}

export interface CameraFilters {
  city: string | "all";
  device: string | "all";
  status: CameraStatus | "all";
  source: CameraSource | "all";
}

export const DEFAULT_FILTERS: CameraFilters = {
  city: "all",
  device: "all",
  status: "all",
  source: "all",
};
