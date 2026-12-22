import { expect } from '@playwright/test'

export const PLACES = {
  orlando: { lat: 28.54, lon: -81.38, name: 'Orlando, FL', tz: 'America/New_York', zip: '32801', town: 'Orlando', st: 'FL' },
  marcell: { lat: 47.59, lon: -93.69, name: 'Marcell, MN', tz: 'America/Chicago', zip: '56657', town: 'Marcell', st: 'MN' },
  duluth: { lat: 46.78, lon: -92.09, name: 'Duluth, MN', tz: 'America/Chicago', zip: '55802', town: 'Duluth', st: 'MN' },
}

const NICE = {
  temperature_2m: 74, apparent_temperature: 74, precipitation_probability: 0, precipitation: 0, weather_code: 1, cloud_cover: 20,
  visibility: 30000, wind_speed_10m: 4, wind_gusts_10m: 8, wind_direction_10m: 90, pressure_msl: 1015,
}
export const WINTER = { temperature_2m: 23, apparent_temperature: 12, wind_speed_10m: 12, wind_gusts_10m: 30 }

function openMeteo(place, now, change) {
  const first = Math.floor(now / 86400) * 86400 - 30 * 86400
  const time = Array.from({ length: 34 * 24 }, (_, i) => first + i * 3600)
  const hourly = { time }
  for (const k of Object.keys(NICE)) hourly[k] = time.map((t) => ({ ...NICE, ...change(t) })[k])
  return { timezone: place.tz, hourly }
}

const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags })
export const OSM = [
  node(1, 28.55, -81.37, { leisure: 'slipway', name: 'Lake Eola Ramp', access: 'yes' }),
  node(2, 28.56, -81.36, { leisure: 'slipway' }),
  node(3, 28.53, -81.36, { leisure: 'slipway', name: 'Club Dock', access: 'private' }),
  node(4, 28.5505, -81.371, { natural: 'water', name: 'Lake Eola' }),
  node(5, 28.52, -81.4, { canoe: 'put_in', name: 'Econ River Landing', access: 'yes', waterway: 'river' }),
  { type: 'way', id: 1448534310, center: { lat: 28.5, lon: -81.4 }, tags: { leisure: 'slipway' } },
]

/**
 * Answers every outside request from memory, at a fixed moment. Anything unexpected fails.
 * Pass a function in place of any answer to throw, delay or change it per request.
 */
export async function mock(page, o = {}) {
  const now = Date.parse(o.now ?? '2026-06-10T16:00:00Z')
  await page.clock.install({ time: now })
  const log = []
  const place = o.place ?? PLACES.orlando
  const near = (url, name) => Number(new URL(url).searchParams.get(name))
  const answers = {
    'api.open-meteo.com': (url) => openMeteo(Object.values(PLACES).find((p) => Math.abs(p.lat - near(url, 'latitude')) < 1) ?? place, (o.clock?.() ?? now) / 1000, o.change ?? (() => ({}))),
    'geocoding-api.open-meteo.com': () => ({}),
    'api.zippopotam.us': (url) => {
      const p = Object.values(PLACES).find((x) => url.endsWith(x.zip))
      return p ? { places: [{ latitude: `${p.lat}`, longitude: `${p.lon}`, 'place name': p.town, 'state abbreviation': p.st }] } : 404
    },
    'api.weather.gov': () => ({ features: [], properties: {} }),
    'api.waterdata.usgs.gov': () => ({ features: [] }),
    overpass: () => ({ elements: OSM }),
    arcgis: () => ({ features: [] }),
    'api.bigdatacloud.net': () => ({ city: 'Testville', principalSubdivisionCode: 'US-FL' }),
    ...o.answers,
  }
  await page.route(/^https:/, async (route) => {
    const url = route.request().url()
    log.push({ url, body: route.request().postData() ?? '' })
    const { hostname } = new URL(url)
    if (/fonts\./.test(hostname) || (/tile/.test(hostname) && !o.tiles)) return route.abort()
    const key = answers[hostname] ? hostname : /overpass/.test(url) ? 'overpass' : /query\?/.test(url) ? 'arcgis' : null
    const a = key && (await answers[key](url))
    if (a === 'fail' || !key) return route.abort()
    if (typeof a === 'number') return route.fulfill({ status: a, body: '{}' })
    return route.fulfill({ json: a }).catch(() => {}) // the page may have moved on
  })
  return log
}

export async function openAt(page, place = PLACES.orlando, path = '/') {
  await page.addInitScript((l) => localStorage.setItem('paddlecast.location.v1', JSON.stringify(l)), { lat: place.lat, lon: place.lon, name: place.name })
  await page.goto(path)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
}
export const verdict = (page) => page.locator('#decision')
