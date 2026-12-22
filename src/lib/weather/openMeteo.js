// Free without a key, but only for non-commercial use. Charging for the app or running ads needs their paid plan.
export const credit = { name: 'Open-Meteo', text: 'Weather by', url: 'https://open-meteo.com/' }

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
]

/** Includes the past week to judge how cold the water is. */
export async function fetchWeather(lat, lon, getJSON) {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: HOURLY.join(','),
    timezone: 'auto',
    timeformat: 'unixtime',
    past_days: '7',
    forecast_days: '3',
    wind_speed_unit: 'mph',
    temperature_unit: 'fahrenheit',
    precipitation_unit: 'inch',
  })
  const d = await getJSON(`https://api.open-meteo.com/v1/forecast?${params}`)
  const hours = d.hourly.time.map((t, i) => ({ t, ...Object.fromEntries(HOURLY.map((k) => [k, d.hourly[k]?.[i] ?? null])) }))
  return { offset: d.utc_offset_seconds, hours }
}
