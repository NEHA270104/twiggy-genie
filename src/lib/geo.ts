const AVG_SPEED_KMPH = 20; // city traffic
const HANDOFF_MIN = 5;     // pickup + drop buffer

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371, toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function travelMin(distanceKm: number): number {
  return Math.round((distanceKm / AVG_SPEED_KMPH) * 60) + HANDOFF_MIN;
}

/** Delivery ETA = prep time + distance-based travel time (brief M2). */
export function etaMin(prepTimeMin: number, distanceKm: number): number {
  return prepTimeMin + travelMin(distanceKm);
}

/** Is a restaurant open right now? Uses opening hours (IST) when present, else the is_open flag. */
export function isOpenNow(r: { isOpen: boolean; opensAt: string | null; closesAt: string | null }, now = new Date()): boolean {
  if (!r.isOpen) return false;
  if (!r.opensAt || !r.closesAt) return true;
  const ist = new Date(now.getTime() + 330 * 60_000);
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const toMin = (s: string) => { const [h, m] = s.split(":").map(Number); return h * 60 + (m || 0); };
  const o = toMin(r.opensAt), c = toMin(r.closesAt);
  return o <= c ? mins >= o && mins < c : mins >= o || mins < c; // handles past-midnight closing
}
