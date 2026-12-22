import { distMiles } from './geo.js'

// What we can find out about one chosen water body: what kind it is, and any official readings near it.

const GREAT = /\blake (superior|michigan|huron|erie|ontario|st\.? clair)\b/i
const WORDS = [
  ['coast', /\b(bay|gulf|ocean|sound|lagoon|intracoastal|harbor|inlet|estuary|beach|strait|marsh)\b/gi],
  ['river', /\b(river|creek|fork|bayou|branch|stream|canal|slough|run|ditch)\b/gi],
  ['lake', /\b(lakes?|ponds?|reservoir|millpond|flowage|impoundment)\b/gi],
]
const LARGE_ACRES = 3000

/**
 * 'river' | 'lake' | 'large-lake' | 'great-lake' | 'coast' | 'unknown'. A source's own label wins.
 * Otherwise the last water word in the name decides: "Bear Lake Canal" is a canal.
 */
export function waterKind({ water, name, hint, acres, lat, lon }) {
  const text = (water || name || '').replace(/\(.*?\)/g, ' ')
  if (GREAT.test(text) && lat > 41 && lat < 49.5 && lon > -93 && lon < -75.5) return 'great-lake'
  let kind = hint ?? null
  if (!kind) {
    let last = -1
    for (const [k, re] of WORDS) for (const m of text.matchAll(re)) if (m.index > last) [last, kind] = [m.index, k]
  }
  if (kind === 'lake' && acres >= LARGE_ACRES) return 'large-lake'
  return kind ?? 'unknown'
}

const USGS = 'https://api.waterdata.usgs.gov/ogcapi/v1/collections'
const FRESH = 24 * 3600
const NEAR_MILES = 10
const GENERIC = /\b(lakes?|ponds?|reservoir|rivers?|creek|fork|branch|canal|bayou|the|of|at|near|north|south|east|west|upper|lower|little|big|launch|ramp|park|boat|st|saint|saint\.)\b/g
const SITE_TYPES = { river: /^ST/, lake: /^LK/, 'large-lake': /^LK/, 'great-lake': /^(LK|OC|ES)/, coast: /^(OC|ES)/, unknown: /^(LK|ST|ES)/ }

/** True when a station's name carries every distinctive word of the water's name. */
export function sameWater(waterName, station) {
  const words = (waterName || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z\s]/g, ' ').replace(GENERIC, ' ').split(/\s+/).filter((w) => w.length > 2)
  const have = ` ${station.toLowerCase().replace(/[^a-z\s]/g, ' ')} `
  return words.length > 0 && words.every((w) => have.includes(` ${w} `))
}

/** Drops old, discontinued, flagged and impossible readings, nearest first. */
export function usableReadings(json, { lat, lon, min, max, now = Date.now() / 1000 }) {
  return (json?.features ?? [])
    .flatMap(({ geometry, properties: p }) => {
      const value = p?.value == null || p.value === '' ? NaN : Number(p.value)
      const t = Date.parse(p?.time) / 1000
      if (!geometry || !(value >= min && value <= max) || !(now - t <= FRESH && t <= now + 3600)) return []
      if ((p.qualifier ?? []).length) return []
      const miles = distMiles(lat, lon, geometry.coordinates[1], geometry.coordinates[0])
      return miles <= NEAR_MILES ? [{ id: p.monitoring_location_id, value, t, miles, provisional: p.approval_status !== 'Approved' }] : []
    })
    .sort((a, b) => a.miles - b.miles)
}

async function nearest(param, limits, spot, kind, getJSON) {
  // Snapped to a quarter degree so launches near each other ask for the same box and share the answer.
  const snap = (v) => Math.round(v * 4) / 4
  const dLat = NEAR_MILES / 69 + 0.13
  const dLon = dLat / Math.cos((spot.lat * Math.PI) / 180)
  const [lat, lon] = [snap(spot.lat), snap(spot.lon)]
  const bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((v) => v.toFixed(3)).join(',')
  const list = usableReadings(await getJSON(`${USGS}/latest-continuous/items?f=json&parameter_code=${param}&bbox=${bbox}&limit=500`), { ...spot, ...limits })
  const ids = [...new Set(list.map((r) => r.id))].slice(0, 5)
  const sites = await Promise.all(ids.map((id) => getJSON(`${USGS}/monitoring-locations/items/${id}?f=json`).catch(() => null)))
  let nearby = null
  for (const [i, id] of ids.entries()) {
    const p = sites[i]?.properties
    // Wells also report temperature, so the site type has to match the water.
    if (!p || !SITE_TYPES[kind].test(p.site_type_code)) continue
    const r = { ...list.find((x) => x.id === id), station: titleCase(p.monitoring_location_name), url: `https://waterdata.usgs.gov/monitoring-location/${id}/` }
    if (sameWater(spot.water || spot.name, p.monitoring_location_name)) return { same: r, nearby }
    nearby ??= r
  }
  return { same: null, nearby }
}

const titleCase = (s) => s.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/, ([a-z]{2})$/i, (m) => m.toUpperCase())

/** Share by which flow rose or fell over about a day, or null. */
export function flowChange(json) {
  const pts = (json?.features ?? []).map((f) => [Date.parse(f.properties.time), Number(f.properties.value)]).filter(([t, v]) => Number.isFinite(t) && v > 0).sort((a, b) => a[0] - b[0])
  if (pts.length < 8) return null
  const [t1, v1] = pts[pts.length - 1]
  const old = pts.find(([t]) => t >= t1 - 25 * 3600000)
  return t1 - old[0] >= 20 * 3600000 ? v1 / old[1] - 1 : null
}

/** NWS grid values cover spans like "2026-12-22T00:00:00+00:00/PT2H". */
export function readWaves(grid) {
  const { uom, values } = grid?.properties?.waveHeight ?? {}
  if (!values?.length || uom !== 'wmoUnit:m') return null
  return values.flatMap(({ validTime, value }) => {
    const [from, span] = validTime.split('/')
    const m = span?.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?)?/)
    const t = Date.parse(from) / 1000
    if (!m || value == null) return []
    return [{ from: t, to: t + (+(m[1] ?? 0) * 24 + +(m[2] ?? 0)) * 3600, feet: value * 3.28084 }]
  })
}

/**
 * Everything known about a chosen launch's water. Each part can fail alone and is then null,
 * and `failed` names what didn't answer so the app can say so.
 */
export async function fetchWaterBody(spot, getJSON) {
  const kind = waterKind(spot)
  const failed = []
  const attempt = (label, p) => p.catch(() => (failed.push(label), null))
  const open = kind === 'great-lake' || kind === 'coast'
  const [temp, flow, waves] = await Promise.all([
    attempt('water temperature', nearest('00010', { min: -2, max: 45 }, spot, kind, getJSON)),
    kind === 'river' ? attempt('river flow', nearest('00060', { min: 0, max: 5e6 }, spot, kind, getJSON)) : null,
    open
      ? attempt('waves', getJSON(`https://api.weather.gov/points/${spot.lat.toFixed(4)},${spot.lon.toFixed(4)}`).then((d) => getJSON(d.properties.forecastGridData)).then(readWaves))
      : null,
  ])
  const f = (r) => (r ? { ...r, fahrenheit: r.value * 1.8 + 32 } : null)
  let gauge = null
  if (flow?.same) {
    const since = new Date(Date.now() - 27 * 3600000).toISOString().slice(0, 13) + ':00:00Z'
    const past = await attempt('river trend', getJSON(`${USGS}/continuous/items?f=json&monitoring_location_id=${flow.same.id}&parameter_code=00060&time=${since}/..&limit=400`))
    gauge = { ...flow.same, change: flowChange(past) }
  }
  return { kind, name: spot.water || spot.name, temperature: f(temp?.same), nearby: f(temp?.nearby), flow: gauge, waves, failed, checkedAt: Date.now() }
}
