import { dayStart } from './time.js'
import { solunarDay, sunTimes } from './solunar.js'
import { readPressure } from './pressure.js'
import { coldOutlook } from './cold.js'
import { paddleScore, biteScore, bestStretch } from './scores.js'

/** Everything the dashboard shows for one local day. */
export function buildDay(weather, loc, dayIndex) {
  const { offset, hours } = weather
  const start = dayStart(offset, dayIndex)
  const end = start + 86400
  const { windows, moon } = solunarDay(loc.lat, loc.lon, start)
  const sun = sunTimes(loc.lat, loc.lon, start)
  // Best windows only count hours with some light, since nobody launches at 2 AM.
  const isLit = (r) => sun.dawn && r.t + 3600 > sun.dawn && r.t < (sun.dusk ?? end)
  const cold = coldOutlook(hours, start, hours.filter((h) => h.t >= start && h.t < end && isLit(h)))
  const ctx = { lat: loc.lat, lon: loc.lon, windows, moon, sun, hours, cold }

  const rows = []
  hours.forEach((h, i) => {
    if (h.t < start || h.t >= end) return
    rows.push({
      ...h,
      i,
      pressure: readPressure(hours, i),
      paddle: paddleScore(h, ctx),
      bite: biteScore(h, i, ctx),
    })
  })

  const lit = rows.filter(isLit)
  const pressure = hours.filter((h) => h.t >= start - 6 * 3600 && h.t < end).map((h) => ({ t: h.t, p: h.pressure_msl }))

  return {
    start,
    end,
    offset,
    rows,
    windows,
    moon,
    sun,
    pressure,
    cold,
    best: { paddle: bestStretch(lit, 'paddle'), bite: bestStretch(lit, 'bite') },
    hi: Math.max(...rows.map((r) => r.temperature_2m ?? -999)),
    lo: Math.min(...rows.map((r) => r.temperature_2m ?? 999)),
  }
}

export function currentRowIndex(day, now = Date.now() / 1000) {
  const i = day.rows.findIndex((r) => now >= r.t && now < r.t + 3600)
  return i
}
