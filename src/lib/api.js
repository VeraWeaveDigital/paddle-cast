import { getJSON } from './http.js'
import { validSpot } from './geo.js'
import { fetchOfficial } from './launchSources.js'
import { listLakes, mergeLaunches, RADIUS_MILES, readOsm } from './launches.js'

// Network helpers. Every source here is free and keyless, and allows browser (CORS) requests.

/**
 * Places matching a zip code or town. More than one means the name is shared, so ask which.
 * Throws 'zip-format' for a wrong-length number and 'not-found' when nothing matches.
 */
export async function findPlaces(text) {
  const q = text.trim().replace(/\s+/g, ' ')
  if (/^[\d-]+$/.test(q)) {
    const zip = q.match(/^(\d{5})(-\d{4})?$/)?.[1]
    if (!zip) throw new Error('zip-format')
    return [await geocodeZip(zip)]
  }
  const [, town, state] = q.match(/^(.*?)(?:[,\s]+([a-z]{2}))?$/i)
  const abbr = state && Object.values(STATES).includes(state.toUpperCase()) ? state.toUpperCase() : null
  const all = await searchTown(abbr ? town : q)
  const matches = abbr ? all.filter((p) => p.name.endsWith(`, ${abbr}`)) : all
  if (!matches.length) throw new Error('not-found')
  const exact = matches.filter((p) => p.town.toLowerCase() === (abbr ? town : q).toLowerCase())
  const list = exact.length ? exact : matches.slice(0, 1)
  return list.filter((p, i) => list.findIndex((x) => x.name === p.name) === i)
}

async function geocodeZip(zip) {
  try {
    const p = (await getJSON(`https://api.zippopotam.us/us/${zip}`, {}, 10000)).places?.[0]
    const at = { lat: Number(p?.latitude), lon: Number(p?.longitude) }
    if (p && validSpot(at.lat, at.lon)) return { ...at, name: `${p['place name']}, ${p['state abbreviation']}`, zip }
  } catch {
    /* fall through to the second service */
  }
  const [place] = await searchTown(zip)
  if (!place) throw new Error('not-found')
  return { ...place, zip }
}

async function searchTown(q) {
  const d = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?${new URLSearchParams({ name: q, count: '10', language: 'en', format: 'json', countryCode: 'US' })}`)
  return (d.results ?? [])
    .filter((r) => validSpot(r.latitude, r.longitude))
    .map((r) => ({ lat: r.latitude, lon: r.longitude, town: r.name, name: [r.name, r.admin1 && stateAbbr(r.admin1)].filter(Boolean).join(', ') }))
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

const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const WATER_CACHE = 'paddlecast.water.v3'
const WATER_TTL = 7 * 24 * 3600 * 1000
const RETRY_TTL = 3600 * 1000

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(WATER_CACHE)) || {}
  } catch {
    return {}
  }
}
function storeWater(key, entry) {
  try {
    const keep = Object.entries({ ...readCache(), [key]: entry }).sort((a, b) => b[1].at - a[1].at).slice(0, 5)
    localStorage.setItem(WATER_CACHE, JSON.stringify(Object.fromEntries(keep)))
  } catch {
    /* no storage, or it's full */
  }
}

/**
 * Lakes and launches near a spot. `onUpdate` is called as soon as anything is ready (saved or official
 * lists come first, the community map can take a minute) and again when the picture is complete.
 *
 * Result: { launches, lakes, sources, community: 'loading'|'ok'|'failed', savedAt }
 * A source that failed is reported, never passed off as "no launches here".
 */
export async function loadWaterNearby(lat, lon, onUpdate, miles = RADIUS_MILES) {
  const radiusM = Math.round(miles * 1609.34)
  const key = `${lat.toFixed(2)},${lon.toFixed(2)},${miles}`
  const saved = readCache()[key]
  const age = saved ? Date.now() - saved.at : Infinity
  const shape = (sites, els, sources, community, savedAt = null) => {
    const osm = readOsm(els ?? [], savedAt ?? Date.now())
    return { launches: mergeLaunches(sites, osm.launches, lat, lon, miles), lakes: listLakes(osm.lakes, lat, lon, miles), sources, community, savedAt }
  }
  if (saved) {
    onUpdate(shape(saved.sites, saved.els, saved.sources, 'ok', saved.at))
    if (age < (saved.sources.every((s) => s.ok) ? WATER_TTL : RETRY_TTL)) return
  }

  const osmLoad = fetchOsm(lat, lon, radiusM).then((els) => ({ els }), () => ({ els: null }))
  const official = await fetchOfficial(lat, lon, radiusM, getJSON)
  if (!saved && official.sites.length) onUpdate(shape(official.sites, [], official.sources, 'loading'))

  const { els } = await osmLoad
  if (els) {
    // A list that failed this time keeps its saved records.
    const sites = [...official.sites, ...(saved?.sites ?? []).filter((p) => official.sources.some((s) => !s.ok && s.id === p.source.id))]
    storeWater(key, { at: Date.now(), els, sites, sources: official.sources })
    onUpdate(shape(sites, els, official.sources, 'ok'))
  } else if (!saved) onUpdate(shape(official.sites, [], official.sources, 'failed'))
}

/**
 * Raw OpenStreetMap records. Public Overpass servers are often busy, so ask all of them at once and
 * take the first good answer.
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
out center tags 1500;`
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

const STATES = { Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO', Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID', Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA', Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN', Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR', Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD', Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA', 'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY' }
function stateAbbr(s) {
  return STATES[s] || s
}
