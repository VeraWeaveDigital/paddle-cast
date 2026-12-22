import { curve } from './curve.js'
import { pressureInfluence, readPressure } from './pressure.js'

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)))

export function rating(score) {
  if (score >= 80) return { word: 'Great', tone: 'great' }
  if (score >= 60) return { word: 'Good', tone: 'good' }
  if (score >= 40) return { word: 'Fair', tone: 'fair' }
  return { word: 'Poor', tone: 'poor' }
}

/** What to call a score that may not exist. The one place that turns a state into words. */
export function scoreLabel(s) {
  if (s.state === 'blocked') return { word: s.issues?.every((i) => i.level !== 'block' || i.id === 'dark') ? 'Too dark' : "Don't go", tone: 'poor' }
  if (s.state === 'unknown' || s.score == null) return { word: 'No score', tone: 'fair' }
  return rating(s.score)
}

/** Optional comfort preference. It scales how wind feels, and never touches a warning. */
export const COMFORT = {
  relaxed: { label: 'Relaxed', wind: 1.25 },
  recreational: { label: 'Recreational', wind: 1 },
  experienced: { label: 'Experienced', wind: 0.85 },
}

const WIND = [[5, 100], [10, 76], [15, 46], [20, 16], [25, 0]]
const GUST = [[15, 0], [19, -12], [25, -30], [30, -60], [40, -100]]
const FOG = [[400, -60], [1000, -45], [1600, -25], [5000, 0]]
const FEEL = [[20, -50], [32, -40], [45, -25], [55, -10], [62, 0], [90, 0], [95, -10], [103, -40]]

/**
 * How pleasant an hour is for kayaking, 0 to 100, after checking it for hazards.
 * `score` is null when the hour is blocked or can't be judged, and `state` says which.
 *
 * @param {import('./assess.js').Issue[]} issues
 */
export function paddleScore(h, issues, comfort = 'relaxed') {
  const worst = issues[0]?.level
  const reasons = issues.map((i) => ({ good: false, text: i.title, issue: i }))
  const parts = []
  const add = (points, text) => parts.push({ points, good: points >= 0, text })
  const w = h.wind_speed_10m
  const g = h.wind_gusts_10m
  const feel = h.apparent_temperature ?? h.temperature_2m

  if (w != null) {
    const base = curve(WIND, w * COMFORT[comfort].wind)
    const breezy = g != null && g >= 19
    if (w <= 6) add(base - 100, breezy ? `${Math.round(w)} mph wind between gusts` : `Calm, ${Math.round(w)} mph wind`)
    else add(base - 100, w <= 11 ? `Light ${Math.round(w)} mph breeze` : `Windy, ${Math.round(w)} mph`)
    parts[0].good = w <= 11 && !breezy
  }
  if (g != null) {
    const p = curve(GUST, g)
    if (p < 0) add(p, `Gusts to ${Math.round(g)} mph`)
  }
  const pp = h.precipitation_probability
  if (h.precipitation != null && h.precipitation >= 0.04) add(-12 - (pp ?? 0) * 0.3, 'Rain or snow falling')
  else if (pp) add(-pp * 0.3, `${Math.round(pp)}% chance of rain`)
  if (h.visibility != null && h.visibility < 5000) add(curve(FOG, h.visibility), h.visibility < 1600 ? 'Fog' : 'Hazy')
  if (feel != null) {
    const p = curve(FEEL, feel)
    if (p < 0) add(p, `${feel >= 90 ? 'Hot' : feel < 45 ? 'Cold' : 'Cool'}, feels ${Math.round(feel)}°`)
    else if (feel >= 62 && feel <= 86) add(0, `Comfortable ${Math.round(feel)}°`)
  }

  const raw = 100 + parts.reduce((s, p) => s + p.points, 0)
  const cap = Math.min(100, ...issues.map((i) => i.cap ?? 100))
  const said = new Set(issues.map((i) => i.id))
  const listed = parts
    .filter((p) => !(p.text.startsWith('Gusts') && (said.has('gusts') || said.has('gust-spread'))) && !(p.text === 'Fog' && said.has('fog')))
    .filter((p) => p.good || p.points <= -2)
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
  return {
    score: worst === 'block' || worst === 'unknown' ? null : clamp(Math.min(raw, cap)),
    state: worst === 'block' ? 'blocked' : worst === 'unknown' ? 'unknown' : worst === 'caution' ? 'caution' : 'ok',
    issues,
    reasons: [...reasons, ...listed],
  }
}

/**
 * An experimental estimate of kayak-fishing conditions, 0 to 100. It is not a chance of catching fish.
 * Kayak limits come first: with no Paddle Score there is no Bite Score.
 */
export function biteScore(h, i, ctx, paddle) {
  const parts = []
  const add = (points, text) => parts.push({ points, good: points >= 0, text })
  const mid = h.t + 1800

  const win = ctx.windows.find((w) => mid >= w.from && mid <= w.to)
  if (win) add(win.kind === 'major' ? 12 : 7, win.kind === 'major' ? 'Major feeding window' : 'Minor feeding window')

  for (const [when, label] of [[ctx.sun.sunrise, 'Near sunrise'], [ctx.sun.sunset, 'Near sunset']]) {
    if (when == null) continue
    const p = curve([[45, 15], [120, 0]], Math.abs(mid - when) / 60)
    if (p >= 2) add(p, label)
  }

  const pressure = pressureInfluence(readPressure(ctx.hours, i))
  if (pressure == null) parts.push({ points: 0, good: false, text: 'Pressure history missing' })
  else if (Math.abs(pressure) >= 1) add(pressure, pressure > 0 ? 'Falling pressure may help' : 'Rising pressure may hurt')

  if (h.cloud_cover != null && h.cloud_cover >= 65) add(5, 'Cloud cover')
  const w = h.wind_speed_10m
  if (w != null && w >= 4 && w <= 12) add(5, 'Light chop')
  else if (w != null && w > 15) add(-10, 'Hard to hold position in this wind')
  if (ctx.moon.strong) add(3, `Near ${ctx.moon.phase < 0.25 || ctx.moon.phase > 0.75 ? 'new' : 'full'} moon`)

  const score = clamp(42 + parts.reduce((s, p) => s + p.points, 0))
  const open = paddle.score != null
  return {
    score: open ? score : null,
    state: open ? 'ok' : paddle.state,
    issues: paddle.issues,
    reasons: open ? parts.sort((a, b) => Math.abs(b.points) - Math.abs(a.points)) : [{ good: false, text: paddle.state === 'unknown' ? 'Needs a Paddle Score first' : 'Not a time to be on the water' }],
  }
}

const CODES = {
  0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Overcast', 45: 'Fog', 48: 'Freezing fog',
  51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
  61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain',
  71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains',
  80: 'Rain showers', 81: 'Rain showers', 82: 'Heavy showers', 85: 'Snow showers', 86: 'Snow showers',
  95: 'Thunderstorms', 96: 'Thunderstorms, hail', 99: 'Thunderstorms, hail',
}
export const skyWord = (c) => CODES[c] ?? 'Not available'

const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
export const compass = (deg) => (deg == null ? null : DIRS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16])

export const inHg = (hpa) => hpa * 0.02953
