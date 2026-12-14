const EARTH_RADIUS_KM = 6371;
const AVERAGE_CITY_SPEED_KMH = 30;
const MIN_ETA_MINUTES = 2;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

export function estimateEtaMinutes(distanceKm: number): number {
  const rawMinutes = Math.round((distanceKm / AVERAGE_CITY_SPEED_KMH) * 60);
  return Math.max(MIN_ETA_MINUTES, rawMinutes);
}
