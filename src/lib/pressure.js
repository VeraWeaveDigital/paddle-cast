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
const FAST_FALL_3H = -2.5
const FAST_RISE_3H = 2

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
  reading.fast = d3 <= FAST_FALL_3H || d3 >= FAST_RISE_3H
  return reading
}

const ACTIVITY = {
  falling: { word: 'Falling', score: 80, bite: 14, note: 'Falling pressure' },
  fallingFast: { word: 'Falling fast', score: 65, bite: 6, note: 'Pressure dropping fast' },
  steady: { word: 'Steady', score: 55, bite: 4 },
  rising: { word: 'Rising', score: 35, bite: -6, note: 'Rising pressure' },
  risingFast: { word: 'Rising fast', score: 20, bite: -12, note: 'Pressure rising fast' },
}

/**
 * How active fish are likely to be going by pressure alone: `score` is 0-100, and `bite` is how much
 * the same reading moves the full Bite Score. Null when the trend is unknown.
 */
export function fishActivity({ trend, fast }) {
  return trend ? ACTIVITY[fast ? `${trend}Fast` : trend] : null
}
