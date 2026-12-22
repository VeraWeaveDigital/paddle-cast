import { describe, expect, it } from 'vitest'
import { buildDay, currentRowIndex } from '../../src/lib/model.js'
import { decide } from '../../src/lib/decision.js'
import { coldOutlook, freezing } from '../../src/lib/cold.js'
import { biteScore, compass, paddleScore, skyWord } from '../../src/lib/scores.js'
import { readAlerts } from '../../src/lib/alerts.js'
import { at, clear, forecast, MARCELL, NICE, ORLANDO, rowAt } from './fixtures.js'

const NOON = '2026-06-10T16:00:00Z' // noon in Orlando
const now = at(NOON)
const only = (from, to, patch) => (t) => (t >= at(from) && t < at(to) ? patch : {})
const day = (change, o = {}, place = ORLANDO, n = now, tz) => buildDay(forecast(n, change, tz), place, o.dayIndex ?? 0, { alerts: clear, now: n, ...o })
const noon = (patch, o) => rowAt(day(only(NOON, '2026-06-10T17:00:00Z', patch), o), NOON)
const ids = (row) => row.paddle.issues.map((i) => i.id)

describe('a good hour', () => {
  it('scores well with nothing to warn about', () => {
    const r = noon({})
    expect(r.paddle.state).toBe('ok')
    expect(r.paddle.score).toBeGreaterThanOrEqual(80)
    expect(r.bite.score).toBeGreaterThan(0)
  })
})

describe('S02 missing data is never zero', () => {
  for (const k of ['wind_speed_10m', 'wind_gusts_10m', 'temperature_2m', 'weather_code']) {
    it(`withholds the score without ${k}`, () => {
      const r = noon({ [k]: null })
      expect(r.paddle.score).toBeNull()
      expect(r.paddle.state).toBe('unknown')
      expect(r.bite.score).toBeNull()
    })
  }
  it('keeps a known hazard when other data is missing', () => {
    const r = noon({ wind_speed_10m: null, weather_code: 95 })
    expect(r.paddle.state).toBe('blocked')
    expect(ids(r)).toEqual(expect.arrayContaining(['storm', 'missing']))
  })
  it('keeps genuine zeros', () => {
    expect(noon({ wind_speed_10m: 0, wind_gusts_10m: 0 }).paddle.score).toBeGreaterThanOrEqual(80)
    expect(compass(0)).toBe('N')
  })
  it('does not turn missing direction into north or missing sky into clear', () => {
    expect(compass(null)).toBeNull()
    expect(skyWord(null)).toBe('Not available')
  })
  it('stops scoring a stale forecast', () => {
    const w = forecast(now)
    const d = buildDay({ ...w, fetchedAt: (now - 7 * 3600) * 1000 }, ORLANDO, 0, { alerts: clear, now })
    expect(rowAt(d, NOON).paddle.state).toBe('unknown')
    expect(d.best.paddle).toBeNull()
  })
})

describe('S03 wind and gusts', () => {
  it('never improves as gusts rise, and never jumps', () => {
    let last = 101
    for (let g = 5; g < 30; g++) {
      const s = noon({ wind_gusts_10m: g }).paddle.score
      expect(s).toBeLessThanOrEqual(last)
      last = s
    }
  })
  it('is Poor at 25 mph gusts and has no score from 30', () => {
    expect(noon({ wind_gusts_10m: 25 }).paddle.score).toBeLessThan(40)
    for (const g of [30, 40, 60]) expect(noon({ wind_gusts_10m: g }).paddle.state).toBe('blocked')
  })
  it('does not say calm when gusts dominate', () => {
    expect(noon({ wind_speed_10m: 5, wind_gusts_10m: 25 }).paddle.reasons.map((r) => r.text).join()).not.toMatch(/calm/i)
  })
  it('falls smoothly with sustained wind', () => {
    const s = [0, 5, 8, 10, 12, 15, 19].map((w) => paddleScore({ ...NICE, wind_speed_10m: w, wind_gusts_10m: w }, [], 'recreational').score)
    expect([...s].sort((a, b) => b - a)).toEqual(s)
    expect(s[1]).toBe(100)
    expect(s[3]).toBe(76)
    expect(s[5]).toBe(46)
  })
})

describe('S04 storms, fog and other weather', () => {
  it('blocks the storm hour and the hours next to it', () => {
    const d = day(only(NOON, '2026-06-10T17:00:00Z', { weather_code: 95 }))
    for (const t of ['2026-06-10T15:00:00Z', NOON, '2026-06-10T17:00:00Z']) expect(rowAt(d, t).paddle.state).toBe('blocked')
    expect(rowAt(d, '2026-06-10T18:00:00Z').paddle.state).toBe('ok')
  })
  it('gets worse as fog thickens, and blocks dense fog', () => {
    expect(noon({ visibility: 50 }).paddle.state).toBe('blocked')
    expect(noon({ visibility: 999 }).paddle.score).toBeLessThan(40)
    expect(noon({ visibility: 1500 }).paddle.score).toBeLessThan(noon({ visibility: 4000 }).paddle.score)
  })
  it('uses the fog code when visibility is missing', () => {
    expect(ids(noon({ visibility: null, weather_code: 45 }))).toContain('fog')
  })
  it('blocks freezing rain, and holds heavy rain and heat to Poor', () => {
    expect(noon({ weather_code: 66 }).paddle.state).toBe('blocked')
    expect(noon({ precipitation: 0.4 }).paddle.score).toBeLessThan(40)
    expect(noon({ apparent_temperature: 105 }).paddle.score).toBeLessThan(40)
  })
})

describe('S09 official alerts', () => {
  const alert = (event, from, to) => ({ features: [{ id: 'x', properties: { event, status: 'Actual', messageType: 'Alert', onset: from, ends: to } }] })
  const active = (event) => noon({}, { alerts: { status: 'ok', list: readAlerts(alert(event, '2026-06-10T15:00:00Z', '2026-06-10T18:00:00Z')) } })
  it('blocks on warnings and small craft advisories', () => {
    for (const e of ['Severe Thunderstorm Warning', 'Small Craft Advisory', 'Flood Warning']) expect(active(e).paddle.state).toBe('blocked')
  })
  it('keeps beach alerts on the coast and off inland lakes', () => {
    const list = readAlerts(alert('Rip Current Statement', '2026-06-10T15:00:00Z', '2026-06-10T18:00:00Z'))
    const at = (kind) => noon({}, { alerts: { status: 'ok', list }, ...(kind && { water: { kind, failed: [] } }) }).paddle
    expect(at('lake').state).toBe('ok')
    expect(at('coast').state).toBe('blocked')
    expect(at('unknown').state).toBe('blocked')
    expect(at(null)).toMatchObject({ state: 'caution', score: 59 })
  })
  it('holds a watch to Poor', () => expect(active('Severe Thunderstorm Watch').paddle.score).toBeLessThan(40))
  it('ignores expired and unrelated alerts', () => {
    expect(noon({}, { alerts: { status: 'ok', list: readAlerts(alert('Flood Warning', '2026-06-10T10:00:00Z', '2026-06-10T14:00:00Z')) } }).paddle.state).toBe('ok')
    expect(readAlerts(alert('Air Quality Alert', NOON, NOON))).toEqual([])
  })
  it('tells a failed check from a clear one', () => {
    const r = noon({}, { alerts: { status: 'error', list: [] } })
    expect(ids(r)).toContain('alerts-unchecked')
    expect(r.paddle.score).toBeLessThan(80)
  })
  it('rejects a malformed answer', () => expect(() => readAlerts({})).toThrow())
})

describe('S01 S05 S10 S12 cold and ice', () => {
  const start = at('2026-04-10T05:00:00Z')
  const past = (n, f, step = 1) => Array.from({ length: n }, (_, i) => ({ t: start - (n - i) * step * 3600, temperature_2m: f(i) }))
  const kind = (hours) => coldOutlook(hours, start, []).kind
  it('uses raw averages at the edges', () => {
    expect(kind(past(168, () => 32))).toBe('ice')
    expect(kind(past(168, () => 32.4))).toBe('danger')
    expect(kind(past(168, () => 45))).toBe('danger')
    expect(kind(past(168, () => 46))).toBe('cool')
    expect(kind(past(168, () => 61))).toBe('none')
  })
  it('still warns with 71 readings, and says they are partial', () => {
    for (const n of [71, 72]) expect(kind(past(n, () => 30))).toBe('ice')
    expect(coldOutlook(past(71, () => 30), start, []).partial).toBe(true)
    expect(coldOutlook(past(72, () => 30), start, []).partial).toBe(false)
  })
  it('is unknown, not warm, with almost no readings', () => expect(kind(past(10, () => 80))).toBe('unknown'))
  it('remembers a cold month through a mild week', () => {
    const thaw = past(720, (i) => (i < 552 ? 15 : 50))
    expect(['ice', 'danger']).toContain(kind(thaw))
    expect(coldOutlook(thaw, start, [], { river: true }).kind).toBe('cool')
  })
  it('treats 32.4 degrees of air as freezing, matching the 32 on screen', () => {
    expect(freezing(32.4)).toBe(true)
    expect(freezing(33)).toBe(false)
  })
  it('never calls a warm afternoon Great after a cold week', () => {
    const n = at('2026-04-10T19:00:00Z')
    const d = day((t) => (t < at('2026-04-10T04:00:00Z') ? { temperature_2m: 46 } : { temperature_2m: 70 }), {}, ORLANDO, n)
    const r = d.rows[currentRowIndex(d, n)]
    expect(r.paddle.score).toBeLessThan(60)
    expect(ids(r)).toContain('cool-water')
  })
})

describe('Marcell in winter never invites kayak fishing', () => {
  const n = at('2026-12-22T18:00:00Z')
  const days = [0, 1, 2].map((dayIndex) => day(() => ({ temperature_2m: 20, apparent_temperature: 8 }), { dayIndex }, MARCELL, n, 'America/Chicago'))
  it('blocks every hour and offers no window', () => {
    for (const d of days) {
      expect(d.rows.every((r) => r.paddle.score == null && r.bite.score == null)).toBe(true)
      expect(d.best).toEqual({ paddle: null, bite: null })
    }
  })
  it('leads with the water', () => {
    const out = decide(days, days[0], days[0].rows[currentRowIndex(days[0], n)], true)
    expect(out.title).toBe('Avoid launching.')
    expect(out.reason).toMatch(/Ice and dangerously cold water are possible\. .*Water conditions are unverified/)
    expect(out.next).toMatch(/No suitable window found/)
  })
})

describe('S08 S13 an Orlando evening', () => {
  const n = at('2026-06-11T02:00:00Z') // 10 PM
  const days = [0, 1, 2].map((dayIndex) => day(() => ({}), { dayIndex }, ORLANDO, n))
  const row = days[0].rows[currentRowIndex(days[0], n)]
  it('has no expired action', () => {
    expect(days[0].best).toEqual({ paddle: null, bite: null })
    expect(days[0].hadWindow).toBe(true)
  })
  it('says the day has ended and points to tomorrow', () => {
    const out = decide(days, days[0], row, true)
    expect(out.title).toBe('Too dark to paddle now.')
    expect(out.reason).toBe("Today's paddling window has ended.")
    expect(out.next).toMatch(/Thu/)
  })
})

describe('S06 S07 water types', () => {
  const water = (w) => noon({}, { water: { failed: [], ...w } })
  const wave = (feet) => [{ from: at('2026-06-10T00:00:00Z'), to: at('2026-06-12T00:00:00Z'), feet }]
  it('says river hazards are unverified, and holds the score under Great', () => {
    const r = water({ kind: 'river' })
    expect(ids(r)).toContain('river-unverified')
    expect(r.paddle.score).toBeLessThan(80)
  })
  it('drops to Poor when the river is rising fast', () => {
    expect(water({ kind: 'river', flow: { change: 0.8, station: 'X', miles: 1 } }).paddle.score).toBeLessThan(40)
  })
  it('handles Great Lakes waves: small, large and missing', () => {
    expect(water({ kind: 'great-lake', waves: wave(1) }).paddle.state).toBe('caution')
    expect(water({ kind: 'great-lake', waves: wave(4) }).paddle.state).toBe('blocked')
    expect(ids(water({ kind: 'great-lake', waves: null }))).toContain('waves-unknown')
  })
  it('lets a cold reading raise a warning, but never a warm one remove it', () => {
    const t = (f) => ({ kind: 'lake', temperature: { fahrenheit: f, station: 'X', miles: 1 } })
    expect(water(t(44)).paddle.state).toBe('blocked')
    const n = at('2026-01-10T17:00:00Z')
    const d = day(() => ({ temperature_2m: 40 }), { water: { failed: [], ...t(70) } }, ORLANDO, n)
    expect(d.rows.every((r) => r.paddle.score == null)).toBe(true)
  })
})

describe('Q04 Q08 one fishing assessment', () => {
  it('stays put when pressure history is missing', () => {
    const r = noon({}, {})
    const ctx = { hours: [{ ...NICE, t: now }], windows: [], moon: { strong: false }, sun: {} }
    expect(biteScore({ ...NICE, t: now }, 0, ctx, r.paddle).reasons.map((x) => x.text)).toContain('Pressure history missing')
  })
  it('does not reach Good on the moon alone', () => {
    const ctx = { hours: [{ ...NICE, t: now }], windows: [{ kind: 'major', from: now - 3600, to: now + 7200 }], moon: { strong: true, phase: 0 }, sun: {} }
    expect(biteScore({ ...NICE, wind_speed_10m: 0, t: now }, 0, ctx, noon({}).paddle).score).toBeLessThan(60)
  })
})
