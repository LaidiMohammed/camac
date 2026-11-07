export type CameraStatus = "open" | "weak" | "secured";
export type CameraSource = "lab" | "shodan";
export type Country = "FR" | "DZ";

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
  country: Country;
}

export interface CameraFilters {
  country: Country | "all";
  city: string | "all";
  device: string | "all";
  status: CameraStatus | "all";
  source: CameraSource | "all";
}

export const DEFAULT_FILTERS: CameraFilters = {
  country: "all",
  city: "all",
  device: "all",
  status: "all",
  source: "all",
};
