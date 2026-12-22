import { sunAltitude } from './solunar.js'
import { isFreezing } from './cold.js'
import { alertsFor } from './alerts.js'

/**
 * One list of what could go wrong in an hour. Every headline, score, chart bar, best time and label
 * reads this, so none of them can contradict a warning.
 *
 * block    don't recommend paddling, whatever the score says
 * unknown  something essential is missing, so there is no score
 * caution  allowed, with a cap on how good the hour can look
 *
 * The cutoffs are conservative starting points, not established safety limits. See docs/scoring.md.
 *
 * @typedef {{ id: string, level: 'block'|'unknown'|'caution', title: string, detail?: string, cap?: number, url?: string }} Issue
 */

const isStorm = (c) => c != null && c >= 95
const isFogCode = (c) => c === 45 || c === 48
const isFreezingRain = (c) => c === 56 || c === 57 || c === 66 || c === 67
const mph = (v) => `${Math.round(v)} mph`

export const ESSENTIAL = { wind_speed_10m: 'wind', wind_gusts_10m: 'gusts', temperature_2m: 'air temperature', weather_code: 'sky and storms' }

/** Unverified things keep an hour out of the "Great" range. */
const UNVERIFIED_CAP = 79
const POOR_CAP = 39

/** @returns {Issue[]} most serious first */
export function assessHour(h, prev, next, ctx) {
  const out = []
  const add = (level, id, title, more = {}) => out.push({ level, id, title, ...more })
  const w = h.wind_speed_10m
  const g = h.wind_gusts_10m

  water(add, ctx)

  if (isFreezing(h) && ctx.cold.kind !== 'ice') add('block', 'freezing', ctx.cold.frozenDay ? 'Freezing all day' : 'Below freezing', { detail: 'Spray and wet gear can freeze.' })

  if (isStorm(h.weather_code)) add('block', 'storm', 'Thunderstorms', { detail: 'Get to a building or hard-topped vehicle. Wait at least 30 minutes after the last thunder.' })
  else if (isStorm(prev?.weather_code) || isStorm(next?.weather_code)) add('block', 'storm-near', 'Thunderstorms within an hour', { detail: 'The forecast can be off by an hour. Wait at least 30 minutes after the last thunder.' })

  for (const a of alertsFor(ctx.alerts?.list ?? [], h.t, h.t + 3600)) {
    const kind = ctx.water?.kind
    if (a.surf && ['lake', 'large-lake', 'river'].includes(kind)) continue
    if (a.surf && !kind) add('caution', `alert-${a.id}`, a.event, { detail: 'National Weather Service alert for open shorelines. Stay off the coast.', cap: 59, url: a.url })
    else add(a.blocks ? 'block' : 'caution', `alert-${a.id}`, a.event, { detail: 'National Weather Service alert.', cap: POOR_CAP, url: a.url })
  }
  if (ctx.alerts?.status === 'error') add('caution', 'alerts-unchecked', "Official alerts couldn't be checked", { cap: UNVERIFIED_CAP, detail: 'Check weather.gov before you go.' })

  if (g != null && g >= 30) add('block', 'gusts', `Dangerous gusts, ${mph(g)}`)
  if (w != null && w >= 20) add('block', 'wind', `Too windy, ${mph(w)}`)
  if (g != null && g >= 25 && g < 30) add('caution', 'gusts', `Strong gusts, ${mph(g)}`, { cap: POOR_CAP })
  else if (g != null && w != null && g < 30 && g >= 18 && g - w >= 12) add('caution', 'gust-spread', `Sudden gusts to ${mph(g)}`, { cap: 59 })

  const vis = h.visibility
  if ((vis != null && vis < 400) || (vis == null && isFogCode(h.weather_code))) add('block', 'fog', 'Dense fog')
  else if (vis != null && vis < 1000) add('caution', 'fog', 'Thick fog', { cap: POOR_CAP })
  if (isFreezingRain(h.weather_code)) add('block', 'freezing-rain', 'Freezing rain')
  if (h.precipitation != null && h.precipitation >= 0.3) add('caution', 'heavy-rain', 'Heavy rain', { cap: POOR_CAP })
  if (h.apparent_temperature != null && h.apparent_temperature >= 103) add('caution', 'heat', `Dangerous heat, feels ${Math.round(h.apparent_temperature)}°`, { cap: POOR_CAP })

  const missing = Object.keys(ESSENTIAL).filter((k) => h[k] == null)
  if (missing.length) add('unknown', 'missing', `Missing ${missing.map((k) => ESSENTIAL[k]).join(', ')}`, { detail: 'There is no Paddle Score without it.' })
  if (ctx.stale) add('unknown', 'stale', 'Forecast is out of date', { detail: 'Refresh to get a score.' })

  if (sunAltitude(h.t + 1800, ctx.lat, ctx.lon) < -6) add('block', 'dark', 'Too dark')

  const order = { block: 0, unknown: 1, caution: 2 }
  return out.sort((a, b) => order[a.level] - order[b.level] || (a.id === 'dark') - (b.id === 'dark'))
}

/** Water temperature, ice, and what the chosen water body adds. */
function water(add, { cold, water: body }) {
  const why = coldReason(cold)
  if (cold.kind === 'ice') add('block', 'ice', 'Ice and dangerously cold water are possible', { detail: why })
  else if (cold.kind === 'danger') add('block', 'cold-water', 'Dangerously cold water is likely', { detail: why })
  else if (cold.kind === 'cool') add('caution', 'cool-water', 'Water may still be cold', { detail: `${why} Dress for the water, not the air.`, cap: Math.round(45 + ((cold.basis - 45) / 15) * 34) })
  else if (cold.kind === 'unknown') add('caution', 'water-unknown', 'Water temperature unknown', { detail: 'Too little recent weather to estimate it.', cap: UNVERIFIED_CAP })

  const m = body?.temperature
  if (m && m.fahrenheit < 50 && cold.kind !== 'ice' && cold.kind !== 'danger') add('block', 'cold-water', `Dangerously cold water, ${Math.round(m.fahrenheit)}° measured`, { detail: measuredAt(m) })
  else if (m && m.fahrenheit < 60 && cold.kind === 'none') add('caution', 'cool-water', `Cold water, ${Math.round(m.fahrenheit)}° measured`, { detail: `${measuredAt(m)} Dress for the water, not the air.`, cap: 59 })

  if (!body) return
  if (body.kind === 'river') {
    if (body.flow?.change >= 0.5) add('caution', 'river-rising', `River flow is up ${Math.round(body.flow.change * 100)}% in a day`, { detail: measuredAt(body.flow), cap: POOR_CAP })
    add('caution', 'river-unverified', 'River current and hazards unverified', { detail: 'Check for dams, low bridges, fallen trees and fast water.', cap: UNVERIFIED_CAP })
  }
  if (body.kind === 'great-lake' || body.kind === 'coast') {
    if (body.kind === 'coast') add('caution', 'tides', 'Tides and currents not checked', { detail: 'Look up a local tide table before you launch.', cap: UNVERIFIED_CAP })
    add('caution', 'offshore', 'Offshore wind not checked', { detail: 'Wind blowing away from shore can carry you out.', cap: UNVERIFIED_CAP })
  }
  if (body.kind === 'large-lake') add('caution', 'open-water', 'Big, open lake', { detail: 'Waves build faster than on a small lake. Stay near shore.', cap: UNVERIFIED_CAP })
  if (body.kind === 'unknown') add('caution', 'water-type', 'Water type unknown', { detail: "We can't tell if this is a pond, river or open water.", cap: UNVERIFIED_CAP })
}

const measuredAt = (r) => `USGS reading at ${r.station}, ${r.miles.toFixed(1)} mi away.`

export function coldReason(cold) {
  if (cold.basis == null) return ''
  const span = cold.span === 'month' ? 'The past month' : cold.partial ? `The past ${cold.hours} hours with readings` : 'The past week'
  return `${span} averaged ${Math.round(cold.basis)}° air. Water conditions are unverified.`
}

/** Waves are hourly, so they are assessed next to the hour rather than with the water body. */
export function assessWaves(body, t) {
  if (body?.kind !== 'great-lake' && body?.kind !== 'coast') return []
  const ft = body.waves?.find((v) => t < v.to && t + 3600 > v.from)?.feet
  if (ft == null) return [{ level: 'caution', id: 'waves-unknown', title: 'Waves not checked', detail: 'No wave forecast for this spot and hour.', cap: 59 }]
  if (ft >= 3) return [{ level: 'block', id: 'waves', title: `Waves around ${ft.toFixed(0)} ft` }]
  if (ft >= 1.5) return [{ level: 'caution', id: 'waves', title: `Waves around ${ft.toFixed(1)} ft`, cap: POOR_CAP }]
  return []
}
