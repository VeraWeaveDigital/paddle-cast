import { curve } from './curve.js'

/**
 * @typedef {object} PressureReading  All pressures are sea-level hPa (the same as mb).
 * @property {number|null} currentPressure
 * @property {number|null} pressure3hAgo
 * @property {number|null} pressure6hAgo
 * @property {'rising'|'falling'|'steady'|null} trend  null when there isn't enough data to say
 * @property {boolean} fast  the last 3 hours moved sharply
 */

// Smaller moves than these are normal daily wobble.
const MOVE_3H = 0.6
const MOVE_6H = 1.2

/**
 * The last 3 hours decide the trend. If they were quiet, a slow drift over 6 hours still counts.
 * @returns {PressureReading}
 */
export function readPressure(hours, i) {
  const at = (hoursAgo) => {
    const h = hours[i - hoursAgo]
    return h && h.t === hours[i].t - hoursAgo * 3600 ? (h.pressure_msl ?? null) : null
  }
  const [currentPressure, pressure3hAgo, pressure6hAgo] = [at(0), at(3), at(6)]
  const reading = { currentPressure, pressure3hAgo, pressure6hAgo, trend: null, fast: false }
  if (currentPressure == null || pressure3hAgo == null) return reading

  const d3 = currentPressure - pressure3hAgo
  const d6 = pressure6hAgo == null ? 0 : currentPressure - pressure6hAgo
  const move = Math.abs(d3) >= MOVE_3H ? d3 : Math.abs(d6) >= MOVE_6H ? d6 : 0
  reading.trend = move > 0 ? 'rising' : move < 0 ? 'falling' : 'steady'
  reading.fast = d3 <= -2.5 || d3 >= 2
  return reading
}

export function pressureWord({ trend, fast }) {
  if (!trend) return null
  const word = trend[0].toUpperCase() + trend.slice(1)
  return fast ? `${word} fast` : word
}

/**
 * Points pressure adds to the Bite Score, from -4 to +4, or null without 3 hours of history.
 * Deliberately small: anglers often report better fishing on falling pressure, but it is a hypothesis,
 * and one yellow perch feeding study found no significant effect. See docs/scoring.md.
 */
export function pressureInfluence(r) {
  if (r.currentPressure == null || r.pressure3hAgo == null) return null
  const d3 = r.currentPressure - r.pressure3hAgo
  const d6 = r.pressure6hAgo == null ? null : r.currentPressure - r.pressure6hAgo
  const move = d6 == null ? d3 : 0.7 * d3 + 0.3 * (d6 / 2)
  return curve([[-3.5, 1], [-1.5, 4], [0, 0], [1, -2], [3, -4]], move)
}
