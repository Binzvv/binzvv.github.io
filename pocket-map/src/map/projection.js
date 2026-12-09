import { EXTENT, SHEET } from './data.js';

// Sheet space: x ∈ [-1.5, 1.5], y ∈ [-1, 1] (one unit = one panel).
// Local equirectangular projection centred on the sheet — adequate at city scale.
const R_KM = 6371.0088;
const DEG = Math.PI / 180;
const lonC = (EXTENT.lonMin + EXTENT.lonMax) / 2;
const latC = EXTENT.latC;
const kmPerDegLon = R_KM * DEG * Math.cos(latC * DEG);
const kmPerDegLat = R_KM * DEG;
export const WIDTH_KM = (EXTENT.lonMax - EXTENT.lonMin) * kmPerDegLon;
export const KM_PER_UNIT = WIDTH_KM / 3;
export const SCALE_DENOM = Math.round((WIDTH_KM * 1e5) / SHEET.widthCm / 1000) * 1000;

export function toSheet(lon, lat) {
  return [
    ((lon - lonC) * kmPerDegLon) / KM_PER_UNIT,
    ((lat - latC) * kmPerDegLat) / KM_PER_UNIT,
  ];
}

export function fromSheet(x, y) {
  return [lonC + (x * KM_PER_UNIT) / kmPerDegLon, latC + (y * KM_PER_UNIT) / kmPerDegLat];
}

/** Great-circle distance in km. */
export function haversine([lon1, lat1], [lon2, lat2]) {
  const dLat = (lat2 - lat1) * DEG;
  const dLon = (lon2 - lon1) * DEG;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(a));
}

export function lineLengthKm(line) {
  let d = 0;
  for (let i = 1; i < line.length; i++) d += haversine(line[i - 1], line[i]);
  return d;
}

export function formatLatLon([lon, lat]) {
  return `${Math.abs(lat).toFixed(4)}° N, ${Math.abs(lon).toFixed(4)}° W`;
}
