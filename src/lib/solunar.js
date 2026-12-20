import * as SunCalc from 'suncalc'

const DEG = 180 / Math.PI

/**
 * Solunar windows for one local day, found by sampling the moon's altitude.
 * Major periods: about 2 hours centered on the moon overhead (transit) and underfoot.
 * Minor periods: about 1 hour centered on moonrise and moonset.
 */
export function solunarDay(lat, lon, start) {
  const step = 5 * 60
  const end = start + 86400
  const alt = (t) => SunCalc.getMoonPosition(new Date(t * 1000), lat, lon).altitude * DEG
  const samples = []
  for (let t = start - step; t <= end + step; t += step) samples.push([t, alt(t)])

  const events = []
  for (let i = 1; i < samples.length - 1; i++) {
    const [t, a] = samples[i]
    const [, p] = samples[i - 1]
    const [, n] = samples[i + 1]
    if (t < start || t >= end) continue
    if (a > p && a >= n) events.push({ kind: 'major', what: 'Moon overhead', t })
    if (a < p && a <= n) events.push({ kind: 'major', what: 'Moon underfoot', t })
    // Horizon crossings (0.13° accounts for refraction and the moon's size)
    const h = 0.133
    if ((p - h) * (a - h) <= 0 && p !== a) {
      const tc = t - step + (step * (h - p)) / (a - p)
      events.push({ kind: 'minor', what: a > p ? 'Moonrise' : 'Moonset', t: Math.round(tc) })
    }
  }

  const windows = events
    .map((e) => {
      const half = e.kind === 'major' ? 3600 : 1800
      return { ...e, from: e.t - half, to: e.t + half }
    })
    .sort((a, b) => a.t - b.t)

  const illum = SunCalc.getMoonIllumination(new Date((start + 43200) * 1000))
  return { windows, moon: moonInfo(illum) }
}

function moonInfo({ fraction, phase }) {
  const names = [
    [0.0167, 'New moon'],
    [0.2333, 'Waxing crescent'],
    [0.2667, 'First quarter'],
    [0.4833, 'Waxing gibbous'],
    [0.5167, 'Full moon'],
    [0.7333, 'Waning gibbous'],
    [0.7667, 'Last quarter'],
    [0.9833, 'Waning crescent'],
    [1.01, 'New moon'],
  ]
  const name = names.find(([lim]) => phase < lim)[1]
  // Days from the nearest new or full moon; anglers favor the few days around both.
  const cyc = 29.53
  const toNew = Math.min(phase, 1 - phase) * cyc
  const toFull = Math.abs(phase - 0.5) * cyc
  return { fraction, phase, name, strong: Math.min(toNew, toFull) <= 2.5 }
}

export function sunTimes(lat, lon, start) {
  const t = SunCalc.getTimes(new Date((start + 43200) * 1000), lat, lon)
  const u = (d) => (d && !isNaN(d) ? Math.round(d.getTime() / 1000) : null)
  return { sunrise: u(t.sunrise), sunset: u(t.sunset), dawn: u(t.dawn), dusk: u(t.dusk) }
}

export function sunAltitude(t, lat, lon) {
  return SunCalc.getPosition(new Date(t * 1000), lat, lon).altitude * DEG
}
