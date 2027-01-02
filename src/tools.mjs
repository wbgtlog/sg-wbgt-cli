// Pure logic for find_nearest_wbgt_station / calculate_rest_breaks,
// mirrored from wbgtlog.com src/lib/mcp-tools.ts — keep identical.
// Rest minutes are specified for heavy physical work only; other
// intensities return null, never an invented number.
import fs from 'node:fs';

const stations = JSON.parse(fs.readFileSync(new URL('../data/stations.json', import.meta.url), 'utf8'));

export const inSingapore = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng)
  && lat >= 1.15 && lat <= 1.50 && lng >= 103.55 && lng <= 104.10;

export function haversineKm(lat1, lng1, lat2, lng2) {
  const rad = (d) => d * Math.PI / 180;
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2
    + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function nearestStations(lat, lng, limit = 3) {
  const n = Math.max(1, Math.min(5, Math.floor(limit) || 3));
  return stations
    .map(s => ({
      slug: s.slug, name: s.name, town_center: s.town_center, region: s.region,
      latitude: s.latitude, longitude: s.longitude,
      distance_km: Math.round(haversineKm(lat, lng, s.latitude, s.longitude) * 10) / 10,
      url: `https://wbgtlog.com/sg/stations/${s.slug}`,
    }))
    .sort((a, b) => a.distance_km - b.distance_km)
    .slice(0, n);
}

/** Geocode a Singapore postal code or address via OSM Nominatim
 *  (from the user's own machine/IP; query text goes to OSM). */
export async function geocodeSingapore(query, fetchFn = fetch) {
  const q = String(query).trim().slice(0, 200);
  if (!q) return null;
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=sg&q='
    + encodeURIComponent(/^\d{6}$/.test(q) ? `${q} Singapore` : q);
  const res = await fetchFn(url, {
    headers: { 'user-agent': 'sg-wbgt-mcp/0.1.0 (+https://wbgtlog.com/sg)', accept: 'application/json' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status}). Pass latitude+longitude instead.`);
  const rows = await res.json().catch(() => []);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  const latitude = Number(row.lat), longitude = Number(row.lon);
  if (!inSingapore(latitude, longitude)) return null;
  return { latitude, longitude, display_name: String(row.display_name ?? '').slice(0, 200) };
}

export function calculateRestBreaks(wbgtC, intensity = 'heavy', shiftHours = 8) {
  const hours = Math.max(1, Math.min(16, Math.floor(shiftHours) || 8));
  const band = wbgtC < 31 ? 'low' : wbgtC < 32 ? 'moderate' : wbgtC < 33 ? 'mandatory_rest' : 'high';
  const label = { low: 'LOW', moderate: 'MODERATE', mandatory_rest: '10-MIN REST', high: '15-MIN REST' }[band];
  const restMinPerHour = intensity !== 'heavy' ? null
    : band === 'mandatory_rest' ? 10 : band === 'high' ? 15 : 0;
  const actionEn = band === 'low' ? 'Hydrate regularly; observe workers.'
    : band === 'moderate' ? 'Drink at least 300 ml/hr; watch vulnerable workers.'
    : band === 'mandatory_rest'
      ? 'Heavy physical work: at least 10 minutes shaded rest per hour (mandatory, continuous, paid). Drink at least 300 ml/hr.'
      : 'Heavy physical work: at least 15 minutes shaded rest per hour (continuous, paid; longer as WBGT rises); redeploy vulnerable workers to non-outdoor work. Drink at least 300 ml/hr.';
  return {
    wbgt_c: wbgtC, band, label_en: label, work_intensity: intensity,
    rest_min_per_hour: restMinPerHour,
    rest_basis: intensity !== 'heavy'
      ? 'MOM rest minutes are specified for heavy physical work; no rest minutes are specified for moderate/light work — hydrate, monitor, and rest as needed.'
      : band === 'high' ? 'MOM-listed at least 15 min/hr at ≥33°C; longer breaks as WBGT rises.'
      : band === 'mandatory_rest' ? 'MOM mandatory at least 10 min/hr at ≥32°C for heavy physical work.'
      : 'No rest minutes specified below 32°C.',
    hydration_ml_per_hour: wbgtC >= 31 ? 300 : null,
    shift_hours: hours,
    total_rest_min: restMinPerHour == null ? null : restMinPerHour * hours,
    schedule: restMinPerHour == null ? []
      : Array.from({ length: hours }, (_, i) => ({ hour: i + 1, rest_min: restMinPerHour })),
    action_en: actionEn,
    boundary_en: 'Construction sites with contract sums of S$5 million or more, shipyards and the process industry must measure WBGT on site with a calibrated meter; other outdoor workplaces may reference the nearest NEA station. Verify at mom.gov.sg.',
  };
}
