import { describe, expect, it } from 'vitest'
import { bestWindow } from '../../src/lib/windows.js'
import { dayStart, fmtRange, fmtTime } from '../../src/lib/time.js'
import { pressureInfluence, readPressure } from '../../src/lib/pressure.js'

const H = 3600
const rows = (scores) => scores.flatMap((s, i) => (s === undefined ? [] : [{ t: i * H, paddle: { score: s }, bite: { score: s } }]))
const best = (scores, o) => bestWindow(rows(scores), { tripHours: 2, marginHours: 0, ...o })

describe('Q01 Q02 best windows', () => {
  it('reports a peak that is inside the window', () => {
    const w = best([100, 50, 93, 94, 93])
    expect(w).toMatchObject({ from: 2 * H, to: 5 * H, peak: 94 })
  })
  it('never offers a Poor or blocked stretch', () => {
    expect(best([25, 25, 25, 25])).toBeNull()
    expect(best([90, null, 90, null, 90])).toBeNull()
  })
  it('does not bridge missing hours', () => expect(best([90, undefined, 90, undefined, 90])).toBeNull())
  it('needs the trip and the way back to fit', () => {
    expect(best([90, 90], { marginHours: 1 })).toBeNull()
    expect(best([90, 90, 90], { marginHours: 1 })).toMatchObject({ from: 0, to: 2 * H, leaveBy: 0 })
  })
  it('leaves the margin before a hazard', () => expect(best([90, 90, 90, 90, null], { marginHours: 1 }).to).toBe(3 * H))
  it('drops expired time', () => {
    expect(best([90, 90, 90, 90], { now: 1.5 * H }).from).toBe(1.5 * H)
    expect(best([90, 90, 90, 90], { now: 3 * H })).toBeNull()
  })
  it('stays in daylight', () => expect(best([90, 90, 90, 90, 90], { first: 0.5 * H, last: 3.5 * H })).toMatchObject({ from: 0.5 * H, to: 3.5 * H }))
  it('always keeps the peak inside, for many shapes', () => {
    let seed = 7
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let k = 0; k < 500; k++) {
      const list = Array.from({ length: 24 }, () => (rnd() < 0.15 ? null : Math.round(rnd() * 100)))
      const w = best(list, { marginHours: k % 3, tripHours: 1 + (k % 4) })
      if (!w) continue
      const inside = list.slice(Math.floor(w.from / H), Math.ceil(w.to / H))
      expect(inside.every((s) => s >= 40)).toBe(true)
      expect([Math.min(...inside), Math.max(...inside)]).toEqual([w.low, w.peak])
      expect(w.to - w.from).toBeGreaterThanOrEqual((1 + (k % 4)) * H)
    }
  })
})

describe('Q09 local time and clock changes', () => {
  const NY = 'America/New_York'
  it('has a 23 hour and a 25 hour day', () => {
    const len = (iso) => (dayStart(NY, 1, Date.parse(iso) / 1000) - dayStart(NY, 0, Date.parse(iso) / 1000)) / H
    expect(len('2026-03-08T17:00:00Z')).toBe(23)
    expect(len('2026-11-01T17:00:00Z')).toBe(25)
    expect(len('2026-06-01T17:00:00Z')).toBe(24)
  })
  it('uses the place, not the phone', () => {
    const t = Date.parse('2026-12-22T05:30:00Z') / 1000
    expect(fmtTime(t, NY)).toBe('12:30 AM')
    expect(fmtTime(t, 'America/Los_Angeles')).toBe('9:30 PM')
    expect(dayStart(NY, 0, t)).not.toBe(dayStart('America/Los_Angeles', 0, t))
    expect(fmtRange(t, t + H, NY)).toBe('12:30–1:30 AM')
  })
})

describe('Q05 pressure', () => {
  const series = (list) => list.map((p, i) => ({ t: i * H, pressure_msl: p }))
  const read = (list) => readPressure(series(list), list.length - 1)
  it('never calls missing history steady', () => {
    expect(read([1010]).trend).toBeNull()
    expect(read([null, 1010, 1010, 1010]).trend).toBeNull()
    expect(pressureInfluence(read([1010]))).toBeNull()
  })
  it('does not treat a gap in the hours as history', () => {
    const h = series([1010, 1010, 1010, 1010])
    h[0].t -= H
    expect(readPressure(h, 3).trend).toBeNull()
  })
  it('has no cliff at a 2.5 hPa fall', () => {
    const fall = (d) => pressureInfluence({ currentPressure: 1010 - d, pressure3hAgo: 1010, pressure6hAgo: null })
    expect(Math.abs(fall(2.49) - fall(2.5))).toBeLessThan(0.1)
    for (let d = -6; d <= 6; d += 0.1) expect(Math.abs(fall(d))).toBeLessThanOrEqual(4)
  })
})
