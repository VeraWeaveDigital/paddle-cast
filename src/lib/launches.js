import { distMiles, validSpot } from './geo.js'
import { CORRECTIONS } from './launchCorrections.js'

/**
 * @typedef {object} Launch
 * @property {string} id  source and its own id, like "fl/OR10375RF" or "osm/node/123"
 * @property {string} name
 * @property {string|null} original  the source's name, when ours differs
 * @property {string|null} water
 * @property {'ramp'|'carry-in'} facility
 * @property {'public'|'restricted'|'unverified'|'closed'} access
 *   public means the source lists it as open to the public. It does not mean anyone has checked.
 * @property {boolean|null} fee
 * @property {string[]} notes  permits, limits and other things to know before driving there
 * @property {{ id: string, name: string, url: string|null, imported: number }} source
 * @property {object|null} correction
 */

export const RADIUS_MILES = 12.5

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const SAYS_LAUNCH = /launch|ramp|landing|access|marina|put[- ]?in|take[- ]?out|dock|boat livery/i
const GENERIC = /^(unnamed )?(public )?(boat )?(ramp|launch|landing|access)$/i

/** Reads limits that lists tuck into names, like "(RESIDENT PERMIT REQUIRED)". */
export function readName(raw) {
  let name = clean(raw)
  const notes = []
  let restricted = false
  name = name.replace(/\s*\(([^)]*)\)/g, (whole, inner) => {
    if (/resident/i.test(inner)) {
      notes.push('Residents only, with a city permit.')
      restricted = true
    } else if (/permit|pass|member/i.test(inner)) {
      notes.push(`${sentence(inner)}.`)
      restricted = true
    } else if (/no (gas|motor)|outfitter|small boats|only|closed/i.test(inner)) {
      notes.push(`${sentence(inner)}.`)
      if (/outfitter/i.test(inner)) restricted = true
    } else return whole
    return ''
  })
  return { name: clean(name), notes, restricted }
}
const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase()

function displayName(raw, water) {
  let name = clean(raw)
  if (!name || GENERIC.test(name)) name = clean(water)
  if (!name) return 'Public launch'
  if (name === name.toUpperCase()) name = name.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
  return SAYS_LAUNCH.test(name) ? name : `${name} launch`
}

/** Pools, attractions and utility water are not places to paddle, even when they have a name. */
const NOT_A_LAKE = /^(basin|wastewater|reflecting_pool|fountain|moat|canal|ditch|stream_pool|lock)$/
export const isLake = (t) =>
  t.natural === 'water' && !!t.name && !NOT_A_LAKE.test(t.water || '') && !t.attraction && !t.animal_keeping && !t.tourism && t.leisure !== 'swimming_pool' && t.man_made !== 'yes' && !/\bpool\b/i.test(t.name) && !/^(private|no|customers)$/.test(t.access || '')

const isOsmLaunch = (t) => t.leisure === 'slipway' || t.canoe === 'put_in' || t.amenity === 'boat_launch'

/** Turns raw OpenStreetMap elements into named lakes and launches. */
export function readOsm(els, imported) {
  const pts = els.flatMap((e) => {
    const la = e.lat ?? e.center?.lat
    const lo = e.lon ?? e.center?.lon
    return validSpot(la, lo) ? [{ id: `osm/${e.type}/${e.id}`, lat: la, lon: lo, tags: e.tags || {} }] : []
  })
  const lakes = pts.filter((p) => isLake(p.tags) && !isOsmLaunch(p.tags))
  const launches = pts
    .filter((p) => isOsmLaunch(p.tags))
    .map((p) => {
      const t = p.tags
      // An unnamed ramp borrows a lake's name only as a location hint, never as its own name.
      const near = lakes.map((w) => ({ w, d: distMiles(p.lat, p.lon, w.lat, w.lon) })).filter((x) => x.d < 0.75).sort((a, b) => a.d - b.d)[0]?.w.tags.name ?? null
      const paddle = t.canoe === 'put_in' && t.leisure !== 'slipway'
      const kind = paddle ? 'carry-in spot' : 'boat ramp'
      const own = readName(t.name)
      const restricted = /^(private|no|customers|permit|residents|members)$/.test(t.access || '') || own.restricted
      const notes = [...own.notes]
      if (/^(private|no)$/.test(t.access || '')) notes.push('Mapped as private.')
      if (t.access === 'customers') notes.push('Customers only.')
      if (t.access === 'permit') notes.push('Permit required.')
      if (!t.name) notes.push('No name on the map. Look for signs before you unload.')
      return {
        id: p.id,
        lat: p.lat,
        lon: p.lon,
        name: own.name ? displayName(own.name) : near ? `Unnamed ${kind} near ${near}` : `Unnamed ${kind}`,
        original: null,
        water: near,
        facility: paddle ? 'carry-in' : 'ramp',
        access: restricted ? 'restricted' : /^(yes|public|permissive|designated)$/.test(t.access || '') ? 'public' : 'unverified',
        fee: t.fee === 'yes' ? true : t.fee === 'no' ? false : null,
        notes,
        source: { id: 'osm', name: 'OpenStreetMap, a community map', url: `https://www.openstreetmap.org/${p.id.slice(4)}`, imported },
      }
    })
  return { lakes, launches }
}

/** Turns one record from an official list into a Launch. */
export function readOfficial(src, r, lat, lon, imported) {
  if (!validSpot(lat, lon)) return null
  const own = readName(r.name)
  const name = displayName(own.name, r.water)
  const water = clean(r.water) || null
  return {
    id: `${src.id}/${r.id}`,
    lat,
    lon,
    name,
    original: name === clean(r.name) ? null : clean(r.name) || null,
    water,
    hint: r.kind ?? null,
    acres: r.acres ?? null,
    facility: r.carryIn ? 'carry-in' : 'ramp',
    access: r.closed ? 'closed' : own.restricted || r.restricted ? 'restricted' : 'public',
    fee: r.fee ?? null,
    notes: [...(r.closed ? ['Listed as closed. Check before you drive there.'] : []), ...own.notes, ...(r.note ? [r.note] : []), ...(r.parking === 0 ? ['No parking listed.'] : [])],
    source: { id: src.id, name: src.name, url: src.page ?? null, imported },
  }
}

export function applyCorrections(list) {
  return list.flatMap((p) => {
    const c = CORRECTIONS[p.id]
    if (!c) return [{ ...p, correction: null }]
    if (c.hide) return []
    return [{
      ...p,
      name: c.name ?? p.name,
      original: c.name ? (p.original ?? p.name) : p.original,
      access: c.questionable ? 'unverified' : p.access,
      questionable: !!c.questionable,
      notes: [...(c.questionable ? [`${c.questionable} We can't confirm the public may launch here.`] : []), ...(c.note ? [c.note] : []), ...p.notes],
      correction: { why: c.why ?? c.questionable, evidence: c.evidence, checked: c.checked },
    }]
  })
}

/**
 * Merges lists for one area. Official records come first, and a community ramp within a short walk
 * of one is the same place. Two records in one list are the same only when they nearly touch,
 * never because they share a name.
 */
export function mergeLaunches(official, community, lat, lon, miles = RADIUS_MILES) {
  const kept = []
  for (const p of applyCorrections([...official, ...community])) {
    const twin = kept.find((q) => distMiles(p.lat, p.lon, q.lat, q.lon) < (p.source.id === q.source.id ? 0.03 : 0.15))
    if (twin) twin.alsoIn = [...new Set([...(twin.alsoIn ?? []), p.source.name])].filter((n) => n !== twin.source.name)
    else kept.push({ ...p, mi: distMiles(lat, lon, p.lat, p.lon) })
  }
  const near = kept.filter((p) => p.mi <= miles).sort((a, b) => a.mi - b.mi)
  return nameTwins(near)
}

/** Launches that share a name get told apart by where they sit: "Bear Lake launch, north site". */
function nameTwins(list) {
  const groups = new Map()
  for (const p of list) {
    const key = p.name.toLowerCase()
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  return list.map((p) => {
    const g = groups.get(p.name.toLowerCase())
    if (g.length < 2) return p
    if (g.length > 2) return { ...p, name: `${p.name}, site ${g.indexOf(p) + 1}` }
    const q = g.find((x) => x !== p)
    const northSouth = Math.abs(p.lat - q.lat) >= Math.abs(p.lon - q.lon) * Math.cos((p.lat * Math.PI) / 180)
    return { ...p, name: `${p.name}, ${northSouth ? (p.lat > q.lat ? 'north' : 'south') : p.lon > q.lon ? 'east' : 'west'} site` }
  })
}

const LAKE_TYPES = { reservoir: 'Reservoir', pond: 'Pond', river: 'River', oxbow: 'Oxbow lake', lagoon: 'Lagoon' }

/** One entry per water name, nearest first. */
export function listLakes(lakes, lat, lon, miles = RADIUS_MILES) {
  const byName = new Map()
  for (const w of lakes.map((x) => ({ ...x, mi: distMiles(lat, lon, x.lat, x.lon) })).sort((a, b) => a.mi - b.mi)) {
    if (w.mi > miles) break
    const key = w.tags.name.toLowerCase()
    if (!byName.has(key)) byName.set(key, { id: w.id, lat: w.lat, lon: w.lon, mi: w.mi, name: w.tags.name, type: LAKE_TYPES[w.tags.water] || 'Lake', hint: { river: 'river', lagoon: null }[w.tags.water] ?? null })
  }
  return [...byName.values()].slice(0, 60)
}

const plain = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** The closest usable launch listed on this lake itself, or null. Never a guess from distance alone. */
export function launchOn(lake, launches) {
  return (
    launches
      .filter((p) => p.water && plain(p.water) === plain(lake.name) && !p.questionable && p.access !== 'restricted' && p.access !== 'closed')
      .map((p) => ({ p, d: distMiles(lake.lat, lake.lon, p.lat, p.lon) }))
      .filter((x) => x.d < 10)
      .sort((a, b) => (a.p.access !== 'public') - (b.p.access !== 'public') || a.d - b.d)[0]?.p ?? null
  )
}

/** The nearest launches worth comparing: open to all as far as we know, and one per water. */
export function candidates(launches, max = 6) {
  const open = launches.filter((p) => !p.questionable && (p.access === 'public' || p.access === 'unverified'))
  const seen = new Set()
  return [...open.filter((p) => p.access === 'public'), ...open.filter((p) => p.access !== 'public')]
    .filter((p) => {
      const key = plain(p.water) || p.id
      return !seen.has(key) && seen.add(key)
    })
    .slice(0, max)
}
