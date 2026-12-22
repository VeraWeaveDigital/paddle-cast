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
 * @property {number} offset  the place's UTC offset, seconds
 * @property {Hour[]} hours  in order, from at least 6 hours before local midnight to 3 days out
 * @property {number} fetchedAt  ms
 */

const PROVIDERS = { 'open-meteo': openMeteo, weatherapi: weatherApi }
const provider = PROVIDERS[import.meta.env.VITE_WEATHER_PROVIDER || 'open-meteo']
if (!provider) throw new Error(`Unknown VITE_WEATHER_PROVIDER. Use one of: ${Object.keys(PROVIDERS).join(', ')}`)

/** Who to thank, and the exact wording and link their terms ask for. */
export const weatherCredit = provider.credit

/** @returns {Promise<Weather>} */
export async function fetchWeather(lat, lon) {
  return { ...(await provider.fetchWeather(lat, lon, getJSON)), fetchedAt: Date.now() }
}
