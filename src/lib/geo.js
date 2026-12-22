export function distMiles(aLat, aLon, bLat, bLon) {
  const toR = Math.PI / 180
  const dLat = (bLat - aLat) * toR
  const dLon = (bLon - aLon) * toR
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLon / 2) ** 2
  return 2 * 3958.8 * Math.asin(Math.sqrt(s))
}

/** Real coordinates inside the United States and its territories' rough bounds, in the right order. */
export const validSpot = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && lat > 13 && lat < 72 && lon < -60 && lon > -180

const at = (lat, lon) => `${lat.toFixed(6)},${lon.toFixed(6)}`
export const googleMapsUrl = (lat, lon) => `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', destination: at(lat, lon) })}`
export const appleMapsUrl = (lat, lon) => `https://maps.apple.com/?${new URLSearchParams({ daddr: at(lat, lon) })}`
