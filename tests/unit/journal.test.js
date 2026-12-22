import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { comfortHint, EXPORT_VERSION, exportTrips, readBackup, readTrip } from '../../src/lib/journal.js'

const trip = (o = {}) => ({ id: 'trip-0001', date: '2026-06-01', place: 'Test', lat: 28.5, lon: -81.3, outcome: 'went', catches: 0, photos: [], updatedAt: 100, ...o })
const file = (trips, o = {}) => JSON.stringify({ kind: 'paddle-cast-journal', version: EXPORT_VERSION, trips, ...o })

describe('journal backups', () => {
  it('round trips, keeping zero catches and unknown as unknown', async () => {
    const raw = await exportTrips([readTrip(trip()), readTrip(trip({ id: 'trip-0002', catches: null }))], { photos: true })
    expect(readBackup(raw, []).trips.map((t) => t.catches)).toEqual([0, null])
  })
  it('only replaces a trip with a newer copy', () => {
    const have = [trip()]
    expect(readBackup(file([trip()]), have)).toMatchObject({ trips: [], skipped: 1 })
    expect(readBackup(file([trip({ updatedAt: 101 })]), have).trips).toHaveLength(1)
    expect(readBackup(file([trip(), trip()]), []).trips).toHaveLength(1)
  })
  it('refuses other files and newer versions', () => {
    for (const raw of ['nope', '{}', '[]', 'null', file(null)]) expect(() => readBackup(raw, [])).toThrow(/isn't a Paddle/)
    expect(() => readBackup(file([], { version: EXPORT_VERSION + 1 }), [])).toThrow(/newer version/)
  })
  it('drops bad trips, unknown fields and unsafe photos', () => {
    const r = readBackup(file([{ id: 'x' }, null, trip({ lat: 999, evil: 1, outcome: '__proto__', photos: ['https://example.com/a.jpg', 'data:text/html;base64,AAAA', 'data:image/jpeg;base64,AAAA'] })]), [])
    expect(r.invalid).toBe(2)
    expect(r.trips[0]).toMatchObject({ lat: null, lon: null, outcome: 'went', photos: ['data:image/jpeg;base64,AAAA'] })
    expect(r.trips[0]).not.toHaveProperty('evil')
  })
})

it('comfort hints need several trips and never loosen anything', () => {
  const hard = Array.from({ length: 5 }, () => trip({ difficulty: 'hard' }))
  expect(comfortHint(hard).to).toBe('relaxed')
  expect(comfortHint(hard.slice(1))).toBeNull()
  expect(comfortHint(hard.map((t) => ({ ...t, difficulty: 'easy' })))).toBeNull()
})

it('journal code has no way to use the network', () => {
  for (const f of ['src/lib/journal.js', 'src/components/Journal.jsx']) expect(readFileSync(f, 'utf8')).not.toMatch(/fetch\(|http\.js|XMLHttpRequest|sendBeacon|WebSocket|https?:/)
})
