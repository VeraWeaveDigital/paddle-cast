import { sunAltitude } from './solunar.js'
import { isFreezing } from './cold.js'

const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)))

export function rating(score) {
  if (score >= 80) return { word: 'Great', tone: 'great' }
  if (score >= 60) return { word: 'Good', tone: 'good' }
  if (score >= 40) return { word: 'Fair', tone: 'fair' }
  return { word: 'Poor', tone: 'poor' }
}

const THUNDER = (c) => c >= 95
const lerp = (x, x0, x1, y0, y1) => y0 + ((Math.min(Math.max(x, x0), x1) - x0) / (x1 - x0)) * (y1 - y0)

/** Pressure change over the previous 3 hours, in hPa. */
export function pressureTrend(hours, i) {
  const now = hours[i]?.pressure_msl
  const before = hours[Math.max(0, i - 3)]?.pressure_msl
  if (now == null || before == null) return { delta: 0, word: 'Steady' }
  const delta = now - before
  let word = 'Steady'
  if (delta <= -2.5) word = 'Falling fast'
  else if (delta <= -0.6) word = 'Falling'
  else if (delta >= 2) word = 'Rising fast'
  else if (delta >= 0.6) word = 'Rising'
  return { delta, word }
}

/**
 * Paddle Score: how pleasant and safe it is to be on flat water in a kayak.
 * Wind matters most, then storms, rain, cold, fog and darkness.
 */
export function paddleScore(h, ctx) {
  const notes = []
  const w = h.wind_speed_10m ?? 0
  const g = h.wind_gusts_10m ?? w
  let s
  if (w <= 5) s = 100
  else if (w <= 10) s = lerp(w, 5, 10, 100, 76)
  else if (w <= 15) s = lerp(w, 10, 15, 76, 46)
  else if (w <= 20) s = lerp(w, 15, 20, 46, 16)
  else s = 6
  if (w <= 6) notes.push({ good: true, text: `Calm, ${Math.round(w)} mph wind` })
  else if (w <= 11) notes.push({ good: true, text: `Light ${Math.round(w)} mph breeze` })
  else notes.push({ good: false, text: `Windy, ${Math.round(w)} mph` })

  if (g >= 25) {
    s -= 25
    notes.push({ good: false, text: `Gusts to ${Math.round(g)} mph` })
  } else if (g >= 19) {
    s -= 12
    notes.push({ good: false, text: `Gusts to ${Math.round(g)} mph` })
  }

  const pp = h.precipitation_probability ?? 0
  s -= pp * 0.3
  if ((h.precipitation ?? 0) >= 0.04) {
    s -= 12
    notes.push({ good: false, text: 'Rain falling' })
  } else if (pp >= 50) notes.push({ good: false, text: `${pp}% chance of rain` })

  const tF = h.apparent_temperature ?? h.temperature_2m
  if (tF != null) {
    if (tF < 32) {
      s -= 40
      notes.push({ good: false, text: `Freezing, feels ${Math.round(tF)}°` })
    } else if (tF < 45) {
      s -= 25
      notes.push({ good: false, text: `Cold, feels ${Math.round(tF)}°` })
    } else if (tF < 55) {
      s -= 10
      notes.push({ good: false, text: `Cool, feels ${Math.round(tF)}°` })
    } else if (tF > 95) {
      s -= 15
      notes.push({ good: false, text: `Hot, feels ${Math.round(tF)}°` })
    } else if (tF >= 62 && tF <= 86) notes.push({ good: true, text: `Comfortable ${Math.round(tF)}°` })
  }

  if (h.visibility != null && h.visibility < 1000) {
    s -= 20
    notes.push({ good: false, text: 'Fog' })
  }

  // Cold water outranks a calm, sunny hour, so it caps the score instead of nudging it.
  if (ctx.cold.off) {
    s = Math.min(s, 5)
    notes.unshift({ good: false, text: ctx.cold.iced ? 'Lake likely frozen' : 'Below freezing all day' })
  } else if (isFreezing(h)) {
    s = Math.min(s, 20)
    notes.unshift({ good: false, text: 'Below freezing' })
  } else if (ctx.cold.cold) {
    s = Math.min(s, 39)
    notes.unshift({ good: false, text: 'Dangerously cold water likely' })
  }

  if (THUNDER(h.weather_code)) {
    s = Math.min(s, 8)
    notes.unshift({ good: false, text: 'Thunderstorms, stay off the water' })
  }

  const sun = sunAltitude(h.t, ctx.lat, ctx.lon)
  if (sun < -6) {
    s = Math.min(s, 30)
    notes.push({ good: false, text: 'Dark' })
  }

  return { score: clamp(s), notes: rank(notes) }
}

/**
 * Bite Score: how likely fish are to feed.
 * Solunar windows, dawn and dusk, falling pressure, cloud and a light chop help.
 */
export function biteScore(h, i, ctx) {
  const notes = []
  let s = 38

  const win = ctx.windows.find((w) => h.t + 1800 >= w.from && h.t + 1800 <= w.to)
  if (win?.kind === 'major') {
    s += 26
    notes.push({ good: true, text: 'Major feeding window' })
  } else if (win?.kind === 'minor') {
    s += 15
    notes.push({ good: true, text: 'Minor feeding window' })
  } else if (ctx.windows.some((w) => Math.abs(h.t + 1800 - w.t) < 2.5 * 3600)) s += 4

  const mid = h.t + 1800
  const nearLight = [ctx.sun.sunrise, ctx.sun.sunset].some((x) => x && Math.abs(mid - x) <= 5400)
  if (nearLight) {
    s += 15
    notes.push({ good: true, text: mid < (ctx.sun.sunrise ?? 0) + 5400 ? 'Dawn bite' : 'Dusk bite' })
  }

  const tr = pressureTrend(ctx.hours, i)
  if (tr.word === 'Falling') {
    s += 14
    notes.push({ good: true, text: 'Falling pressure' })
  } else if (tr.word === 'Falling fast') {
    s += 6
    notes.push({ good: true, text: 'Pressure dropping fast' })
  } else if (tr.word === 'Steady') s += 4
  else if (tr.word === 'Rising') {
    s -= 6
    notes.push({ good: false, text: 'Rising pressure' })
  } else {
    s -= 12
    notes.push({ good: false, text: 'Pressure rising fast' })
  }

  if ((h.cloud_cover ?? 0) >= 65) {
    s += 5
    notes.push({ good: true, text: 'Cloud cover' })
  }
  const w = h.wind_speed_10m ?? 0
  if (w >= 4 && w <= 12 && !ctx.cold.iced) {
    s += 5
    notes.push({ good: true, text: 'Light chop' })
  } else if (w > 18) {
    s -= 10
    notes.push({ good: false, text: 'Too windy to fish well' })
  }

  if (ctx.moon.strong) {
    s += 7
    notes.push({ good: true, text: `Near ${ctx.moon.phase < 0.25 || ctx.moon.phase > 0.75 ? 'new' : 'full'} moon` })
  }

  const tF = h.temperature_2m
  if (tF != null && tF < 35) {
    s -= 10
    notes.push({ good: false, text: 'Cold, fish are sluggish' })
  }
  if (THUNDER(h.weather_code)) {
    s = Math.min(s, 15)
    notes.unshift({ good: false, text: 'Thunderstorms nearby' })
  }

  return { score: clamp(s), notes: rank(notes) }
}

function rank(notes) {
  return notes
}

/** Longest stretch of hours scoring within 8 points of the day's best, during daylight-ish hours. */
export function bestStretch(rows, key) {
  if (!rows.length) return null
  const max = Math.max(...rows.map((r) => r[key].score))
  if (max < 25) return null
  let best = null
  let cur = null
  rows.forEach((r, i) => {
    if (r[key].score >= max - 8) {
      if (!cur) cur = { from: i, to: i }
      else cur.to = i
    } else cur = null
    if (cur && (!best || cur.to - cur.from > best.to - best.from)) best = { ...cur }
  })
  return { from: rows[best.from].t, to: rows[best.to].t + 3600, score: max }
}

const CODES = {
  0: 'Clear',
  1: 'Mostly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Freezing drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Rain showers',
  81: 'Rain showers',
  82: 'Heavy showers',
  85: 'Snow showers',
  86: 'Snow showers',
  95: 'Thunderstorms',
  96: 'Thunderstorms, hail',
  99: 'Thunderstorms, hail',
}
export const skyWord = (c) => CODES[c] ?? '—'

export function compass(deg) {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']
  return dirs[Math.round((((deg ?? 0) % 360) + 360) % 360 / 22.5) % 16]
}

export const inHg = (hpa) => hpa * 0.02953
