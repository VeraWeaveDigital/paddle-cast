import { describe, expect, it, vi } from 'vitest'
import { cleanWeather } from '../../src/lib/weather/index.js'
import * as openMeteo from '../../src/lib/weather/openMeteo.js'
import { fetchWaterBody, flowChange, readWaves, sameWater, usableReadings, waterKind } from '../../src/lib/water.js'
import { fetchAlerts } from '../../src/lib/alerts.js'

const now = Date.now() / 1000
const iso = (ago) => new Date((now - ago) * 1000).toISOString()

describe('S11 weather answers', () => {
  const hours = (patch = {}) => Array.from({ length: 48 }, (_, i) => ({ t: i * 3600, temperature_2m: 50, wind_speed_10m: 0, ...patch }))
  it('blanks impossible values and keeps zeros', () => {
    const [h] = cleanWeather({ tz: 'America/Chicago', hours: hours({ temperature_2m: 999, visibility: NaN, wind_gusts_10m: '12', cloud_cover: Infinity }) }).hours
    expect(h).toMatchObject({ temperature_2m: null, visibility: null, wind_gusts_10m: null, cloud_cover: null, wind_speed_10m: 0, pressure_msl: null })
  })
  it('sorts and drops repeats, bad times and short answers', () => {
    const mixed = [...hours().reverse(), { t: 0 }, { t: NaN }]
    expect(cleanWeather({ tz: 'America/Chicago', hours: mixed }).hours).toHaveLength(48)
    expect(() => cleanWeather({ tz: 'America/Chicago', hours: [] })).toThrow()
    expect(() => cleanWeather({ tz: 'America/Chicago', hours: null })).toThrow()
    expect(() => cleanWeather({ tz: 'Nowhere/Land', hours: hours() })).toThrow()
  })
  it('asks Open-Meteo for the app units and leaves missing columns null', async () => {
    const get = vi.fn().mockResolvedValue({ timezone: 'America/Chicago', hourly: { time: [0, 3600], temperature_2m: [1, null] } })
    const w = await openMeteo.fetchWeather(1, 2, get)
    expect(get.mock.calls[0][0]).toMatch(/wind_speed_unit=mph.*temperature_unit=fahrenheit.*precipitation_unit=inch/)
    expect(w.hours[1]).toMatchObject({ temperature_2m: null, wind_speed_10m: null })
  })
})

describe('S06 S07 water types and readings', () => {
  const spot = { lat: 46.75, lon: -91.9 }
  it('names the kind of water', () => {
    const k = (name, more) => waterKind({ name, ...spot, ...more })
    expect(k('Lake Superior')).toBe('great-lake')
    expect(k('St. Johns River')).toBe('river')
    expect(k('Bear Lake Canal')).toBe('river')
    expect(k('Bello Lake')).toBe('lake')
    expect(k('Leech Lake', { acres: 100000 })).toBe('large-lake')
    expect(k('Tampa Bay')).toBe('coast')
    expect(k('Somewhere')).toBe('unknown')
    expect(k('Lake Michigan', { lat: 30, lon: -90 })).toBe('lake')
  })
  it('matches a gauge by its distinctive words', () => {
    expect(sameWater('St. Johns River', 'ST. JOHNS RIVER NEAR DELAND, FL')).toBe(true)
    expect(sameWater('Bello Lake', 'BIGFORK RIVER AT BIG FALLS, MN')).toBe(false)
    expect(sameWater('Long Lake', 'LONGVILLE CREEK')).toBe(false)
    expect(sameWater('The Lake', 'ANY LAKE')).toBe(false)
  })
  const reading = (id, value, ago, lat, lon, more = {}) => ({ geometry: { coordinates: [lon, lat] }, properties: { monitoring_location_id: id, value, time: iso(ago), ...more } })
  it('drops old, flagged, distant, missing and impossible readings', () => {
    const f = [reading('ok', '4.5', 3600, 46.76, -91.9), reading('old', '4', 90000, 46.76, -91.9), reading('flag', '4', 60, 46.76, -91.9, { qualifier: ['ICE'] }), reading('far', '4', 60, 47.5, -91.9), reading('null', null, 60, 46.76, -91.9), reading('hot', '400', 60, 46.76, -91.9)]
    expect(usableReadings({ features: f }, { ...spot, min: -2, max: 45 }).map((r) => r.id)).toEqual(['ok'])
  })
  it('reads wave heights in feet with their time spans', () => {
    const w = readWaves({ properties: { waveHeight: { uom: 'wmoUnit:m', values: [{ validTime: '2026-12-22T00:00:00+00:00/P1DT2H', value: 1 }] } } })
    expect(w[0].feet).toBeCloseTo(3.28)
    expect(w[0].to - w[0].from).toBe(26 * 3600)
    expect(readWaves({ properties: {} })).toBeNull()
  })
  it('works out a day of flow change, or says it cannot', () => {
    const f = (v, ago) => ({ properties: { time: iso(ago), value: String(v) } })
    expect(flowChange({ features: Array.from({ length: 25 }, (_, i) => f(100 + i * 4, (24 - i) * 3600)) })).toBeCloseTo(0.96)
    expect(flowChange({ features: [f(1, 0)] })).toBeNull()
    expect(flowChange(null)).toBeNull()
  })
  const site = (name, type) => ({ properties: { monitoring_location_name: name, site_type_code: type } })
  it('never uses a well or a river for a lake', async () => {
    const get = async (u) => (u.includes('latest') ? { features: [reading('well', '8', 60, 46.75, -91.9), reading('river', '9', 60, 46.76, -91.9), reading('other', '10', 60, 46.77, -91.9)] } : u.includes('well') ? site('Bello Lake well', 'GW') : u.includes('river') ? site('Bello River', 'ST') : site('Other Lake', 'LK'))
    const b = await fetchWaterBody({ ...spot, name: 'Bello Lake' }, get)
    expect(b.temperature).toBeNull()
    expect(b.nearby.station).toBe('Other Lake')
  })
  it('names what failed', async () => {
    const b = await fetchWaterBody({ ...spot, name: 'Lake Superior' }, () => Promise.reject(new Error('x')))
    expect(b).toMatchObject({ kind: 'great-lake', temperature: null, waves: null, failed: ['water temperature', 'waves'] })
  })
})

describe('S09 alert service', () => {
  const alert = (id, event) => ({ id, properties: { event, status: 'Actual', onset: iso(60), ends: iso(-3600) } })
  it('looks over the water beside a shoreline, for boating alerts only', async () => {
    const get = async (u) => ({ features: u.includes('46.7500,-91.9000') ? [] : [alert('a', 'Small Craft Advisory'), alert('b', 'Winter Storm Warning')] })
    const r = await fetchAlerts(46.75, -91.9, get, { marine: true })
    expect(r.list.map((a) => a.event)).toEqual(['Small Craft Advisory'])
    expect((await fetchAlerts(46.75, -91.9, get)).list).toEqual([])
  })
  it('reports failure as failure', async () => expect((await fetchAlerts(1, 2, () => Promise.reject(new Error('x')))).status).toBe('error'))
})
