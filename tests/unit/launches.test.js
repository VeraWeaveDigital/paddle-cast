import { describe, expect, it } from 'vitest'
import { isLake, mergeLaunches, readName, readOfficial, readOsm } from '../../src/lib/launches.js'
import { appleMapsUrl, googleMapsUrl, validSpot } from '../../src/lib/geo.js'

const FL = { id: 'fl', name: 'Florida Fish and Wildlife', page: 'https://myfwc.com/' }
const fl = (id, name, water, lat, lon, more = {}) => readOfficial(FL, { id, name, water, ...more }, lat, lon, 1)
const way = (id, lat, lon, tags) => ({ type: 'way', id, center: { lat, lon }, tags })
const node = (id, lat, lon, tags) => ({ type: 'node', id, lat, lon, tags })
const merge = (official, els, lat = 28.45, lon = -81.4) => mergeLaunches(official, readOsm(els, 1).launches, lat, lon)

describe('launch directory', () => {
  it('L01 leaves out the attraction after every import', () => {
    expect(merge([], [way(1448534310, 28.403797, -81.471469, { leisure: 'slipway' })])).toEqual([])
  })
  it('L02 L03 keeps questionable sites off the public list and says why', () => {
    const list = merge([], [node(2987356133, 28.48018, -81.468371, { leisure: 'slipway', access: 'yes' }), node(4465949793, 28.46868, -81.469095, { leisure: 'slipway' }), node(3396257890, 28.408862, -81.462785, { leisure: 'slipway' })])
    expect(list.map((p) => p.access)).toEqual(['unverified', 'unverified', 'unverified'])
    expect(list.every((p) => p.questionable && /can't confirm/.test(p.notes[0]))).toBe(true)
  })
  it('L04 L05 marks resident ramps restricted and fixes the spelling, keeping the original', () => {
    const [venetian] = merge([fl('OR10375RF', 'BELLE ISLE - VENITIAN BOAT RAMP (RESIDENT PERMIT REQUIRED)', 'LAKE CONWAY', 28.46, -81.36)], [])
    expect(venetian).toMatchObject({ name: 'Belle Isle Venetian Boat Ramp', access: 'restricted' })
    expect(venetian.original).toMatch(/VENITIAN/)
    expect(venetian.notes.join()).toMatch(/Residents only/)
  })
  it('L06 renames Lake Baldwin Park with its alias and engine rule', () => {
    const [p] = merge([fl('OR70039FP', 'LAKE BALDWIN - FLEET PEOPLES PARK', 'LAKE BALDWIN', 28.46, -81.4)], [])
    expect(p.name).toBe('Lake Baldwin Park Boat Ramp')
    expect(p.original).toMatch(/FLEET PEOPLES/)
    expect(p.notes).toContain('No gas engines.')
    expect(p.correction.evidence).toMatch(/cityofwinterpark/)
  })
  it('L07 tells same-name sites apart and never merges by name', () => {
    const list = merge([fl('A1', 'BEAR LAKE', 'BEAR LAKE', 28.45, -81.4), fl('A2', 'BEAR LAKE', 'BEAR LAKE', 28.46, -81.4)], [])
    expect(list).toHaveLength(2)
    expect(list.map((p) => p.name).sort()).toEqual(['Bear Lake launch, north site', 'Bear Lake launch, south site'])
  })
  it('L08 merges the same place from two sources and keeps both names of the source', () => {
    const [p, ...rest] = merge([fl('A1', 'TEST RAMP', 'X LAKE', 28.45, -81.4)], [node(9, 28.4505, -81.4, { leisure: 'slipway' })])
    expect(rest).toEqual([])
    expect(p.source.id).toBe('fl')
    expect(p.alsoIn[0]).toMatch(/OpenStreetMap/)
  })
  it('L09 does not call an untagged community ramp public', () => {
    expect(merge([], [node(9, 28.45, -81.4, { leisure: 'slipway', name: 'Some Ramp' })])[0].access).toBe('unverified')
    expect(merge([], [node(9, 28.45, -81.4, { leisure: 'slipway', access: 'private' })])[0].access).toBe('restricted')
  })
  it('never names an unnamed ramp as if it belonged to nearby water', () => {
    const [p] = merge([], [node(9, 28.45, -81.4, { leisure: 'slipway' }), way(1, 28.4502, -81.4, { natural: 'water', name: 'Clear Lake' })])
    expect(p.name).toBe('Unnamed boat ramp near Clear Lake')
  })
  it('leaves pools out of the lakes', () => {
    for (const t of [{ name: 'Med Pool' }, { name: 'X', attraction: 'animal' }, { name: 'X', leisure: 'swimming_pool' }, { name: 'X', access: 'private' }]) expect(isLake({ natural: 'water', ...t })).toBe(false)
    expect(isLake({ natural: 'water', name: 'Bello Lake' })).toBe(true)
  })
  it('keeps fees and closures, and unknown as unknown', () => {
    expect(fl('Z', 'R', 'W', 28, -81, { closed: true, fee: true })).toMatchObject({ access: 'closed', fee: true })
    expect(fl('Z', 'R', 'W', 28, -81).fee).toBeNull()
  })
  it('reads limits out of names', () => {
    expect(readName('PERKINS (RESIDENT PERMIT REQUIRED)')).toMatchObject({ name: 'PERKINS', restricted: true })
    expect(readName('Main St (north end)').name).toBe('Main St (north end)')
  })
})

describe('L10 coordinates and map links', () => {
  it('rejects swapped and impossible coordinates', () => {
    expect(validSpot(28.5, -81.3)).toBe(true)
    for (const [a, b] of [[-81.3, 28.5], [0, 0], [NaN, -81], [28.5, 81.3]]) expect(validSpot(a, b)).toBe(false)
    expect(fl('Z', 'R', 'W', -81, 28)).toBeNull()
  })
  it('puts latitude first in both links', () => {
    expect(new URL(googleMapsUrl(28.5, -81.3)).searchParams.get('destination')).toBe('28.500000,-81.300000')
    expect(new URL(appleMapsUrl(28.5, -81.3)).searchParams.get('daddr')).toBe('28.500000,-81.300000')
  })
})
