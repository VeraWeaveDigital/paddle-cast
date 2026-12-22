export const ORLANDO = { lat: 28.54, lon: -81.38, name: 'Orlando, FL' }
export const MARCELL = { lat: 47.59, lon: -93.69, name: 'Marcell, MN' }
export const at = (iso) => Date.parse(iso) / 1000

/** Calm, clear and warm. */
export const NICE = {
  temperature_2m: 74, apparent_temperature: 74, precipitation_probability: 0, precipitation: 0, weather_code: 1, cloud_cover: 20,
  visibility: 30000, wind_speed_10m: 4, wind_gusts_10m: 8, wind_direction_10m: 90, pressure_msl: 1015,
}

/** 30 past days and 3 to come around `now`. `change(t, hour)` overrides values per hour. */
export function forecast(now, change = () => ({}), tz = 'America/New_York') {
  const first = Math.floor(now / 86400) * 86400 - 30 * 86400
  const hours = Array.from({ length: 34 * 24 }, (_, i) => {
    const t = first + i * 3600
    return { t, ...NICE, ...change(t) }
  })
  return { tz, hours, fetchedAt: now * 1000 }
}
export const clear = { status: 'ok', list: [] }
export const rowAt = (day, iso) => day.rows.find((r) => r.t === at(iso))
