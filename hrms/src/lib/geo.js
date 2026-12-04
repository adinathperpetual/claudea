/** Great-circle distance in metres. Same formula as the punch() SQL function. */
export function haversine(lat1, lng1, lat2, lng2) {
  const R = 6371000, toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export const GPS_TOLERANCE_MAX = 100;

/** Nearest office and whether the reading is inside it (radius + accuracy, capped at 100 m). */
export function nearestOffice(lat, lng, accuracy, offices) {
  let best = null;
  for (const o of offices.filter((o) => o.active !== false)) {
    const dist = haversine(lat, lng, Number(o.lat), Number(o.lng));
    if (!best || dist < best.distance) best = { office: o, distance: dist };
  }
  if (!best) return null;
  const tolerance = Math.min(Math.max(Number(accuracy) || 0, 0), GPS_TOLERANCE_MAX);
  return { ...best, distance: Math.round(best.distance), inside: best.distance <= Number(best.office.radius_m) + tolerance };
}

export function fmtDistance(m) { return m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`; }
