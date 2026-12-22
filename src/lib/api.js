// Network helpers. Every source here is free and keyless, and allows browser (CORS) requests.

async function getJSON(url, opts = {}, timeoutMs = 20000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}

/** US zip code -> { lat, lon, name } using Zippopotam, with Open-Meteo geocoding as a fallback. */
export async function geocodeZip(zip) {
  const clean = zip.trim()
  if (/^\d{5}$/.test(clean)) {
    try {
      const d = await getJSON(`https://api.zippopotam.us/us/${clean}`, {}, 10000)
      const p = d.places?.[0]
      if (p) {
        return {
          lat: +p.latitude,
          lon: +p.longitude,
          name: `${p['place name']}, ${p['state abbreviation']}`,
          zip: clean,
        }
      }
    } catch {
      /* fall through */
    }
  }
  const d = await getJSON(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(clean)}&count=1&language=en&format=json`,
  )
  const r = d.results?.[0]
  if (!r) throw new Error('not-found')
  return {
    lat: r.latitude,
    lon: r.longitude,
    name: [r.name, r.admin1 && r.country_code === 'US' ? stateAbbr(r.admin1) : r.country].filter(Boolean).join(', '),
    zip: clean,
  }
}

/** Coordinates -> a friendly place name. Falls back to null quietly. */
export async function reverseName(lat, lon) {
  try {
    const d = await getJSON(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`,
      {},
      8000,
    )
    const place = d.city || d.locality
    const region = d.principalSubdivisionCode?.split('-')[1] || d.principalSubdivision
    return place ? [place, region].filter(Boolean).join(', ') : null
  } catch {
    return null
  }
}

export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('unsupported'))
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => reject(new Error(e.code === 1 ? 'denied' : 'unavailable')),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 10 * 60 * 1000 },
    )
  })
}

const HOURLY = [
  'temperature_2m',
  'apparent_temperature',
  'precipitation_probability',
  'precipitation',
  'weather_code',
  'cloud_cover',
  'visibility',
  'wind_speed_10m',
  'wind_gusts_10m',
  'wind_direction_10m',
  'pressure_msl',
  'uv_index',
]

/** Open-Meteo forecast, imperial units, unix timestamps. Includes the past week to judge how cold the water is. */
export async function fetchWeather(lat, lon) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: HOURLY.join(','),
    daily: 'sunrise,sunset,temperature_2m_max,temperature_2m_min',
    timezone: 'auto',
    timeformat: 'unixtime',
    past_days: '7',
    forecast_days: '3',
    wind_speed_unit: 'mph',
    temperature_unit: 'fahrenheit',
    precipitation_unit: 'inch',
  })
  const d = await getJSON(`https://api.open-meteo.com/v1/forecast?${params}`)
  const h = d.hourly
  const hours = h.time.map((t, i) => {
    const row = { t }
    for (const k of HOURLY) row[k] = h[k]?.[i] ?? null
    return row
  })
  return { offset: d.utc_offset_seconds, tz: d.timezone, hours, fetchedAt: Date.now() }
}

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const WATER_CACHE = 'paddlecast.water.v2'
const WATER_TTL = 7 * 24 * 3600 * 1000

function cacheKey(lat, lon) {
  return `${lat.toFixed(2)},${lon.toFixed(2)}`
}
export function cachedWater(lat, lon) {
  try {
    const all = JSON.parse(localStorage.getItem(WATER_CACHE)) || {}
    const hit = all[cacheKey(lat, lon)]
    if (hit && Date.now() - hit.at < WATER_TTL) return shapeWater(hit.els, lat, lon, hit.dnr)
  } catch {
    /* no storage */
  }
  return null
}
function storeWater(lat, lon, els, dnr) {
  try {
    const all = JSON.parse(localStorage.getItem(WATER_CACHE)) || {}
    all[cacheKey(lat, lon)] = { at: Date.now(), els, dnr }
    // keep the five most recent spots
    const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 5)
    localStorage.setItem(WATER_CACHE, JSON.stringify(Object.fromEntries(keep)))
  } catch {
    /* no storage */
  }
}

const DNR = 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/struc_water_access_sites/FeatureServer/0/query'
const nearMinnesota = (lat, lon) => lat > 43.3 && lat < 49.6 && lon > -97.5 && lon < -89.2

/** Minnesota DNR's official public water access sites. OpenStreetMap is missing many of these. */
async function fetchDnr(lat, lon, radiusM) {
  if (!nearMinnesota(lat, lon)) return []
  const params = new URLSearchParams({
    where: '1=1',
    geometry: `${lon.toFixed(5)},${lat.toFixed(5)}`,
    geometryType: 'esriGeometryPoint',
    inSR: '4326',
    outSR: '4326',
    distance: String(radiusM),
    units: 'esriSRUnit_Meter',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: 'objectid,access_name,launch_type,alerts',
    f: 'geojson',
  })
  const d = await getJSON(`${DNR}?${params}`)
  if (!Array.isArray(d.features)) throw new Error('dnr') // ArcGIS reports errors with HTTP 200
  return d.features
    .filter((f) => f.geometry)
    .map(({ geometry, properties: p }) => ({
      id: p.objectid,
      lat: geometry.coordinates[1],
      lon: geometry.coordinates[0],
      name: p.access_name,
      type: p.launch_type,
      alert: p.alerts,
    }))
}

/** Lakes and launches near a spot. Either source can fail without hiding what the other found. */
export async function fetchWater(lat, lon, radiusM = 20000) {
  const [osm, dnr] = await Promise.allSettled([fetchOsm(lat, lon, radiusM), fetchDnr(lat, lon, radiusM)])
  const sites = dnr.value ?? []
  if (osm.status === 'rejected' && !sites.length) throw osm.reason
  // Only remember complete answers, so a source that was down gets asked again next time.
  if (osm.status === 'fulfilled' && dnr.status === 'fulfilled') storeWater(lat, lon, osm.value, sites)
  return { ...shapeWater(osm.value ?? [], lat, lon, sites), lakesMissing: osm.status === 'rejected' }
}

/**
 * Nearby named lakes and boat launches from OpenStreetMap.
 * Public Overpass servers are often busy, so ask all of them at once, take the first good answer,
 * and the caller remembers it on this device for a week (lakes don't move).
 */
async function fetchOsm(lat, lon, radiusM) {
  const a = `(around:${radiusM},${lat.toFixed(5)},${lon.toFixed(5)})`
  const q = `[out:json][timeout:60];
(
  nwr["natural"="water"]["name"]${a};
  nwr["leisure"="slipway"]${a};
  nwr["canoe"="put_in"]${a};
  nwr["amenity"="boat_launch"]${a};
);
out center tags 500;`
  // Busy servers answer 429/502/504 right away, so try a few rounds with growing pauses.
  const delays = [0, 4000, 10000, 20000]
  let lastErr
  for (const wait of delays) {
    if (wait) await new Promise((r) => setTimeout(r, wait))
    try {
      return await raceOverpass(q)
    } catch (e) {
      lastErr = e
    }
  }
  throw lastErr
}

async function raceOverpass(q) {
  const ctrls = OVERPASS.map(() => new AbortController())
  const timer = setTimeout(() => ctrls.forEach((c) => c.abort()), 60000)
  try {
    return await Promise.any(
      OVERPASS.map(async (url, k) => {
        const res = await fetch(url, {
          method: 'POST',
          body: 'data=' + encodeURIComponent(q),
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          signal: ctrls[k].signal,
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const d = await res.json() // error pages come back as XML and fail here
        if (d.remark && /error|timed out/i.test(d.remark)) throw new Error(d.remark)
        // A server with a broken database answers instantly with nothing; only trust empty results from the main one.
        if (!d.elements?.length && k !== 0) throw new Error('empty')
        return d.elements || []
      }),
    )
  } catch (e) {
    throw e.errors?.[0] ?? e
  } finally {
    clearTimeout(timer)
    ctrls.forEach((c) => c.abort())
  }
}

export function distMiles(aLat, aLon, bLat, bLon) {
  const R = 3958.8
  const toR = Math.PI / 180
  const dLat = (bLat - aLat) * toR
  const dLon = (bLon - aLon) * toR
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * toR) * Math.cos(bLat * toR) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(s))
}

function shapeWater(els, lat, lon, dnr = []) {
  const pts = els
    .map((e) => {
      const la = e.lat ?? e.center?.lat
      const lo = e.lon ?? e.center?.lon
      if (la == null) return null
      return { id: `${e.type}/${e.id}`, lat: la, lon: lo, tags: e.tags || {}, mi: distMiles(lat, lon, la, lo) }
    })
    .filter(Boolean)

  const isLaunch = (t) => t.leisure === 'slipway' || t.canoe === 'put_in' || t.amenity === 'boat_launch'
  const skip = /^(basin|wastewater|reflecting_pool|fountain|moat|canal|ditch|stream_pool|lock)$/
  const waterRaw = pts.filter((p) => p.tags.natural === 'water' && !isLaunch(p.tags) && !skip.test(p.tags.water || '') && p.tags.name)

  // One entry per water name, nearest first
  const byName = new Map()
  for (const w of waterRaw.sort((x, y) => x.mi - y.mi)) {
    const key = w.tags.name.toLowerCase()
    if (!byName.has(key)) byName.set(key, w)
  }
  const waters = [...byName.values()].slice(0, 25).map((w) => ({
    id: w.id,
    kind: 'water',
    lat: w.lat,
    lon: w.lon,
    mi: w.mi,
    name: w.tags.name,
    type: waterType(w.tags.water),
  }))

  const official = dnr.map((s) => {
    const carryIn = s.type === 'Carry-In'
    return {
      id: `dnr/${s.id}`,
      kind: 'launch',
      lat: s.lat,
      lon: s.lon,
      mi: distMiles(lat, lon, s.lat, s.lon),
      name: `${(s.name || 'Public').replace(/ Public Water Access Site$/, '')} launch`,
      near: null,
      kindWord: carryIn ? 'Carry-in launch' : 'Boat ramp',
      paddleOnly: carryIn,
      access: /clos|washed out/i.test(s.alert || '') ? 'alert' : null,
    }
  })

  const mapped = pts
    .filter((p) => isLaunch(p.tags))
    .sort((x, y) => x.mi - y.mi)
    .map((p) => {
      const t = p.tags
      let near = null
      let best = 1.2
      for (const w of waterRaw) {
        const d = distMiles(p.lat, p.lon, w.lat, w.lon)
        if (d < best) {
          best = d
          near = w.tags.name
        }
      }
      const paddleOnly = t.canoe === 'put_in' && t.leisure !== 'slipway'
      return {
        id: p.id,
        kind: 'launch',
        lat: p.lat,
        lon: p.lon,
        mi: p.mi,
        name: t.name || (near ? `${near} ${paddleOnly ? 'put-in' : 'launch'}` : paddleOnly ? 'Kayak & canoe put-in' : 'Boat launch'),
        unnamed: !t.name && !near,
        near: t.name ? near : null,
        kindWord: paddleOnly ? 'Kayak & canoe put-in' : 'Boat ramp',
        paddleOnly,
        access: /^(private|no|customers)$/.test(t.access || '') ? 'private' : t.fee === 'yes' ? 'fee' : null,
      }
    })
    // Collapse launches at the same spot (OSM often has a node and a way)
    .filter((p, i, arr) => !arr.slice(0, i).some((q) => distMiles(p.lat, p.lon, q.lat, q.lon) < 0.03))
    // The DNR and OpenStreetMap often place the same ramp a short walk apart; keep the DNR's.
    .filter((p) => !official.some((q) => distMiles(p.lat, p.lon, q.lat, q.lon) < 0.15))

  const launches = [...official, ...mapped].sort((x, y) => x.mi - y.mi).slice(0, 60)

  return { waters, launches }
}

function waterType(w) {
  return { reservoir: 'Reservoir', pond: 'Pond', river: 'River', oxbow: 'Oxbow lake', lagoon: 'Lagoon' }[w] || 'Lake'
}

const STATES = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' }
function stateAbbr(s) {
  return STATES[s] || s
}

export function directionsUrl(lat, lon) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lon.toFixed(6)}`
}
export function appleMapsUrl(lat, lon, name) {
  return `https://maps.apple.com/?daddr=${lat.toFixed(6)},${lon.toFixed(6)}&q=${encodeURIComponent(name)}`
}
