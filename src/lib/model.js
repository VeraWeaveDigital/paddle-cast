import { dayStart } from './time.js'
import { solunarDay, sunTimes } from './solunar.js'
import { readPressure } from './pressure.js'
import { coldOutlook } from './cold.js'
import { assessHour, assessWaves } from './assess.js'
import { paddleScore, biteScore } from './scores.js'
import { bestWindow } from './windows.js'

/** A forecast older than this is shown but no longer scored. */
export const STALE_AFTER = 6 * 3600

/**
 * Everything the dashboard shows for one local day.
 * @param {object} o  alerts, water (the chosen water body), comfort, tripHours, marginHours, now
 */
export function buildDay(weather, place, dayIndex, o = {}) {
  const { tz, hours } = weather
  const now = o.now ?? Date.now() / 1000
  const start = dayStart(tz, dayIndex, now)
  const end = dayStart(tz, dayIndex + 1, now)
  const { windows, moon } = solunarDay(place.lat, place.lon, start, end)
  const sun = sunTimes(place.lat, place.lon, start)
  const inDay = (h) => h.t >= start && h.t < end
  const lit = hours.filter((h) => inDay(h) && sun.dawn && h.t + 3600 > sun.dawn && h.t < (sun.dusk ?? end))
  const cold = coldOutlook(hours, start, lit, { river: o.water?.kind === 'river' })
  const stale = now - weather.fetchedAt / 1000 > STALE_AFTER
  const ctx = { lat: place.lat, lon: place.lon, windows, moon, sun, hours, cold, stale, alerts: o.alerts, water: o.water }

  const rows = []
  hours.forEach((h, i) => {
    if (!inDay(h)) return
    const issues = [...assessHour(h, hours[i - 1], hours[i + 1], ctx), ...assessWaves(o.water, h.t)]
    const rank = { block: 0, unknown: 1, caution: 2 }
    issues.sort((a, b) => rank[a.level] - rank[b.level])
    const paddle = paddleScore(h, issues, o.comfort)
    rows.push({ ...h, i, pressure: readPressure(hours, i), paddle, bite: biteScore(h, i, ctx, paddle) })
  })

  const plan = { tripHours: o.tripHours ?? 2, marginHours: o.marginHours ?? 1, first: sun.dawn, last: sun.dusk }
  const from = dayIndex === 0 ? now : 0
  const temps = rows.map((r) => r.temperature_2m).filter((t) => t != null)
  return {
    index: dayIndex,
    start,
    end,
    tz,
    rows,
    windows,
    moon,
    sun,
    cold,
    pressure: hours.filter((h) => h.t >= start - 6 * 3600 && h.t < end).map((h) => ({ t: h.t, p: h.pressure_msl })),
    best: { paddle: bestWindow(rows, { ...plan, now: from }), bite: bestWindow(rows, { ...plan, key: 'bite', now: from }) },
    // Whether the day had a window at all, so an evening visitor hears "ended", not "none".
    hadWindow: !!bestWindow(rows, plan),
    hi: temps.length ? Math.max(...temps) : null,
    lo: temps.length ? Math.min(...temps) : null,
  }
}

export const currentRowIndex = (day, now = Date.now() / 1000) => day.rows.findIndex((r) => now >= r.t && now < r.t + 3600)
