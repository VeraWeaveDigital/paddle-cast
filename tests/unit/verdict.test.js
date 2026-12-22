import { describe, expect, it } from 'vitest'
import { buildDay, currentRowIndex } from '../../src/lib/model.js'
import { decide, decideDay } from '../../src/lib/decision.js'
import { candidates, launchOn } from '../../src/lib/launches.js'
import { fmtSpan } from '../../src/lib/time.js'
import { at, clear, forecast, ORLANDO } from './fixtures.js'

const verdict = (now, change, o = {}) => {
  const d = [0, 1, 2].map((i) => buildDay(forecast(now, change), ORLANDO, i, { alerts: clear, now, ...o }))
  return { ...decide(d, d[0], d[0].rows[currentRowIndex(d[0], now)], true), day: decideDay(d[0]) }
}
const NOON = at('2026-06-10T16:00:00Z')
const from = (iso, patch) => (t) => (t >= at(iso) ? patch : {})

describe('Go, Caution or Avoid', () => {
  it('says Go only when the trip and the way back both fit', () => {
    expect(verdict(NOON).tone).toBe('go')
    const storm = verdict(NOON, from('2026-06-10T18:00:00Z', { weather_code: 95 })) // 2 PM, so 1 PM is too close
    expect(storm.tone).toBe('caution')
    expect(storm.title).toMatch(/not for long/)
    expect(storm.reason).toMatch(/Around 1 PM, thunderstorms within an hour/)
  })
  it('counts the return margin', () => {
    const wind = from('2026-06-10T18:00:00Z', { wind_speed_10m: 25, wind_gusts_10m: 28 })
    expect(verdict(NOON, wind, { tripHours: 2, marginHours: 0 }).tone).toBe('go')
    expect(verdict(NOON, wind, { tripHours: 2, marginHours: 1 }).tone).toBe('caution')
  })
  it('will not say Go when it gets dark first', () => {
    const v = verdict(at('2026-06-10T23:00:00Z')) // 7 PM, last light 8:49
    expect(v.tone).toBe('caution')
    expect(v.reason).toMatch(/8:49 PM, it gets too dark/)
  })
  it('says Caution for fair paddling and Avoid for hazards', () => {
    expect(verdict(NOON, () => ({ wind_speed_10m: 11, wind_gusts_10m: 15 })).tone).toBe('caution')
    expect(verdict(NOON, () => ({ wind_gusts_10m: 40 })).tone).toBe('stop')
  })
})

describe('comparing places for a day', () => {
  it('gives each its own window and reason', () => {
    expect(verdict(NOON).day).toMatchObject({ tone: 'go' })
    const river = verdict(NOON, undefined, { water: { kind: 'river', failed: [] } }).day
    expect(river).toMatchObject({ tone: 'caution', reason: 'River current and hazards unverified' })
    const cold = verdict(NOON, undefined, { water: { kind: 'lake', failed: [], temperature: { fahrenheit: 44, station: 'X', miles: 1 } } }).day
    expect(cold.tone).toBe('stop')
    expect(cold.reason).toMatch(/Dangerously cold water/)
    expect(cold.window).toBeNull()
  })
  const launch = (id, o = {}) => ({ id, access: 'public', water: null, lat: 28, lon: -81, ...o })
  it('compares one open launch per water, public first', () => {
    const list = [launch('a', { access: 'unverified', water: 'Pond' }), launch('b', { water: 'Lake Eola' }), launch('c', { water: 'LAKE EOLA' }), launch('d', { access: 'restricted' }), launch('e', { questionable: true, access: 'unverified' }), launch('f', { access: 'closed' })]
    expect(candidates(list).map((p) => p.id)).toEqual(['b', 'a'])
  })
  it('sends lake directions only to a launch listed on that lake', () => {
    const lake = { name: 'Lake Eola', lat: 28, lon: -81 }
    expect(launchOn(lake, [launch('near', { water: 'Other Lake' }), launch('gate', { water: 'Lake Eola', access: 'restricted' }), launch('ok', { water: 'LAKE EOLA', lat: 28.01 })]).id).toBe('ok')
    expect(launchOn(lake, [launch('near')])).toBeNull()
    expect(launchOn(lake, [launch('other state', { water: 'Lake Eola', lat: 30 })])).toBeNull()
  })
})

it('writes time spans', () => {
  expect([0, 59, 60, 3600, 7800].map(fmtSpan)).toEqual(['0 min', '0 min', '1 min', '1 hr', '2 hr 10 min'])
})
