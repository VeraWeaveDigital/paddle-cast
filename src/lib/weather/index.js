import { getJSON } from '../http.js'
import * as openMeteo from './openMeteo.js'
import * as weatherApi from './weatherApi.js'

/**
 * Every weather service is wrapped to answer in this one shape, so scoring and screens never
 * know which service is behind them. To add a service, write a module exporting `credit` and
 * `fetchWeather(lat, lon, getJSON)`, then list it below.
 *
 * @typedef {object} Hour  Any value may be null when a service doesn't provide it.
 * @property {number} t  start of the hour, unix seconds
 * @property {number} temperature_2m  °F
 * @property {number} apparent_temperature  °F
 * @property {number} precipitation_probability  0-100
 * @property {number} precipitation  inches
 * @property {number} weather_code  WMO code
 * @property {number} cloud_cover  0-100
 * @property {number} visibility  meters
 * @property {number} wind_speed_10m  mph
 * @property {number} wind_gusts_10m  mph
 * @property {number} wind_direction_10m  degrees the wind comes from
 * @property {number} pressure_msl  sea-level pressure in hPa (the same as mb)
 *
 * @typedef {object} Weather
 * @property {string} tz  the place's time zone, like "America/Chicago"
 * @property {Hour[]} hours  in order, from at least 6 hours before local midnight to 3 days out
 * @property {number} fetchedAt  ms
 */

const PROVIDERS = { 'open-meteo': openMeteo, weatherapi: weatherApi }
const provider = PROVIDERS[import.meta.env.VITE_WEATHER_PROVIDER || 'open-meteo']
if (!provider) throw new Error(`Unknown VITE_WEATHER_PROVIDER. Use one of: ${Object.keys(PROVIDERS).join(', ')}`)

/** Who to thank, and the exact wording and link their terms ask for. */
export const weatherCredit = provider.credit

// Anything outside these limits is a glitch, not weather. It becomes null, never zero.
const LIMITS = {
  temperature_2m: [-80, 140],
  apparent_temperature: [-110, 170],
  precipitation_probability: [0, 100],
  precipitation: [0, 20],
  weather_code: [0, 99],
  cloud_cover: [0, 100],
  visibility: [0, 200000],
  wind_speed_10m: [0, 250],
  wind_gusts_10m: [0, 300],
  wind_direction_10m: [0, 360],
  pressure_msl: [850, 1090],
}

/** Rejects a broken answer and blanks impossible values. */
export function cleanWeather({ tz, hours }) {
  new Intl.DateTimeFormat('en-US', { timeZone: tz }) // throws if the zone is missing or wrong
  const seen = new Set()
  const good = (Array.isArray(hours) ? hours : [])
    .filter((h) => Number.isFinite(h.t) && !seen.has(h.t) && seen.add(h.t))
    .sort((a, b) => a.t - b.t)
    .map((h) => {
      const row = { t: h.t }
      for (const [k, [min, max]] of Object.entries(LIMITS)) row[k] = typeof h[k] === 'number' && h[k] >= min && h[k] <= max ? h[k] : null
      return row
    })
  if (good.length < 24) throw new Error('weather')
  return { tz, hours: good }
}

/** @returns {Promise<Weather>} */
export async function fetchWeather(lat, lon) {
  return { ...cleanWeather(await provider.fetchWeather(lat, lon, getJSON)), fetchedAt: Date.now() }
}
