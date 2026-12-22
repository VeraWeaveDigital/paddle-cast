// There is no nationwide feed of lake temperatures or ice, so recent air stands in for the water.
// It can raise a warning. It can never show that water is warm, open or safe.

export const ICE_AIR = 32
export const DANGER_AIR = 45
/** Below this the water may still be cold enough for cold shock, which the NWS warns about at 50-60°F. */
export const COOL_AIR = 60

const MIN_HOURS = 24
const FULL_HOURS = 72
const DAY = 86400

/** Rounded, so an hour that reads 32° on screen always counts as freezing. */
export const freezing = (t) => t != null && Math.round(t) <= 32
export const isFreezing = (h) => freezing(h?.temperature_2m)

/**
 * How cold the water may be on one local day, from hours before that day began.
 *
 * kind: 'ice' | 'danger' | 'cool' | 'none' | 'unknown'
 * basis: the average behind it, °F. Water lags air, so after a long cold spell the past month still
 *        counts when the last week was mild. Rivers mix and warm faster, so they use the week alone.
 * partial: fewer than three full days of readings, or readings bunched into one or two days
 * frozenDay: daylight never gets above freezing
 */
export function coldOutlook(hours, start, lit, { river = false } = {}) {
  const past = hours.filter((h) => h.t < start && h.temperature_2m != null)
  const week = past.filter((h) => h.t >= start - 7 * DAY)
  const temps = lit.map((h) => h.temperature_2m).filter((t) => t != null)
  const frozenDay = temps.length > 0 && freezing(Math.max(...temps))
  if (week.length < MIN_HOURS) return { kind: 'unknown', basis: null, span: null, hours: week.length, partial: true, frozenDay }

  const weekMean = week.reduce((s, h) => s + h.temperature_2m, 0) / week.length
  let basis = weekMean
  let span = 'week'
  if (!river && past[0].t < start - 10 * DAY) {
    let sum = 0
    let weight = 0
    for (const h of past) {
      const w = Math.exp((h.t - start) / (14 * DAY))
      sum += w * h.temperature_2m
      weight += w
    }
    if (sum / weight < weekMean) {
      basis = sum / weight
      span = 'month'
    }
  }
  const days = new Set(week.map((h) => Math.floor((start - h.t - 1) / DAY)))
  const kind = basis <= ICE_AIR ? 'ice' : basis <= DANGER_AIR ? 'danger' : basis <= COOL_AIR ? 'cool' : 'none'
  return { kind, basis, span, hours: week.length, partial: week.length < FULL_HOURS || days.size < 3, frozenDay }
}
