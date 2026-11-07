/**
 * Géocodage d'une requête libre en lieu — OpenStreetMap.
 * Nominatim d'abord (usage raisonnable, 1 req/s, attribution OSM),
 * photon (komoot) en secours. Aucune clé, aucun compte, rien n'est stocké.
 */
export interface PlaceHit {
  lat: number;
  lng: number;
  label: string;
}

export async function geocodePlace(query: string): Promise<PlaceHit | null> {
  const q = query.trim();
  if (!q) return null;

  // 1) Nominatim
  try {
    const resp = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&countrycodes=fr&addressdetails=0`,
      { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6000) },
    );
    if (resp.ok) {
      const rows: Array<{ lat: string; lon: string; display_name: string }> = await resp.json();
      if (rows.length > 0) {
        return {
          lat: Number(rows[0].lat),
          lng: Number(rows[0].lon),
          label: rows[0].display_name,
        };
      }
    }
  } catch {
    /* falls back to photon */
  }

  // 2) photon (komoot) — fallback gratuit, sans clé
  try {
    const resp = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1&lang=fr`,
      { signal: AbortSignal.timeout(6000) },
    );
    if (resp.ok) {
      const data: { features?: Array<{ geometry: { coordinates: [number, number] }; properties: { name?: string; city?: string; country?: string } }> } =
        await resp.json();
      const f = data.features?.[0];
      if (f) {
        const [lng, lat] = f.geometry.coordinates;
        const label = [f.properties.name, f.properties.city, f.properties.country]
          .filter(Boolean)
          .join(", ");
        return { lat, lng, label: label || q };
      }
    }
  } catch {
    /* no result */
  }

  return null;
}
