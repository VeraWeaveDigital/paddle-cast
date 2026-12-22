// Free for commercial use up to 100,000 calls a month, as long as the app credits WeatherAPI.com.
export const credit = { name: 'WeatherAPI.com', text: 'Powered by', url: 'https://www.weatherapi.com/' }

// WeatherAPI.com requires the key to stay secret, and anything in this site's code is public. So the app
// calls a small server of ours that adds the key and passes the request on to https://api.weatherapi.com/v1.
const BASE = import.meta.env.VITE_WEATHERAPI_PROXY

/**
 * The free plan has one past day, which covers the 6 hour pressure trend. It is not enough for the
 * cold-water estimate, which needs three or more past days and stays quiet without them.
 */
export async function fetchWeather(lat, lon, getJSON) {
  if (!BASE) throw new Error('Set VITE_WEATHERAPI_PROXY to use WeatherAPI.com')
  const get = (path, extra) => getJSON(`${BASE}/${path}?${new URLSearchParams({ q: `${lat.toFixed(2)},${lon.toFixed(2)}`, ...extra })}`)

  const forecast = await get('forecast.json', { days: '3', aqi: 'no', alerts: 'no' })
  const { localtime, localtime_epoch: epoch } = forecast.location
  const offset = localOffset(localtime, epoch)
  const yesterday = new Date((epoch + offset - 86400) * 1000).toISOString().slice(0, 10)
  const past = await get('history.json', { dt: yesterday }).catch(() => null)

  const days = [...(past?.forecast.forecastday ?? []), ...forecast.forecast.forecastday]
  return { offset, hours: days.flatMap((d) => d.hour).map(toHour) }
}

/** UTC offset in seconds, from the place's wall clock ("2026-12-21 9:05") and the matching unix time. */
function localOffset(localtime, epoch) {
  const [y, mo, d, h, mi] = localtime.match(/\d+/g).map(Number)
  return Math.round((Date.UTC(y, mo - 1, d, h, mi) / 1000 - epoch) / 900) * 900
}

function toHour(h) {
  return {
    t: h.time_epoch,
    temperature_2m: h.temp_f ?? null,
    apparent_temperature: h.feelslike_f ?? null,
    precipitation_probability: Math.max(Number(h.chance_of_rain ?? 0), Number(h.chance_of_snow ?? 0)),
    precipitation: h.precip_in ?? null,
    weather_code: WMO[h.condition?.code] ?? null,
    cloud_cover: h.cloud ?? null,
    visibility: h.vis_miles == null ? null : h.vis_miles * 1609.34,
    wind_speed_10m: h.wind_mph ?? null,
    wind_gusts_10m: h.gust_mph ?? null,
    wind_direction_10m: h.wind_degree ?? null,
    pressure_msl: h.pressure_mb ?? null,
  }
}

// WeatherAPI.com condition codes to the WMO codes the app uses. Dust, smoke and haze have no entry.
const WMO = {
  1000: 0, 1003: 2, 1006: 3, 1009: 3, 1030: 45, 1135: 45, 1147: 48,
  1063: 80, 1066: 85, 1069: 66, 1072: 56, 1087: 95, 1114: 75, 1117: 75,
  1150: 51, 1153: 51, 1168: 56, 1171: 57, 1180: 61, 1183: 61, 1186: 63, 1189: 63, 1192: 65, 1195: 65,
  1198: 66, 1201: 67, 1204: 66, 1207: 67, 1210: 71, 1213: 71, 1216: 73, 1219: 73, 1222: 75, 1225: 75, 1237: 77,
  1240: 80, 1243: 81, 1246: 82, 1249: 85, 1252: 86, 1255: 85, 1258: 86, 1261: 77, 1264: 77,
  1273: 95, 1276: 95, 1279: 95, 1282: 95,
}
