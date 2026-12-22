// The trip journal lives in this browser's IndexedDB and nowhere else.
// This file must never import a network helper: no journal data leaves the device.

const DB = 'paddlecast-journal'
const DB_VERSION = 1
export const EXPORT_VERSION = 1
const EXPORT_KIND = 'paddle-cast-journal'
export const OUTCOMES = { went: 'Went out', 'turned-back': 'Turned back early', canceled: 'Stayed home' }
export const MATCHES = { yes: 'Yes', partly: 'Partly', no: 'No', '': 'Not sure' }
export const DIFFICULTY = { easy: 'Easier than expected', expected: 'As expected', hard: 'Harder than expected', '': 'Not noted' }
const MAX_PHOTOS = 6

function open() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) return reject(new Error('unsupported'))
    const req = indexedDB.open(DB, DB_VERSION)
    // Later versions add steps here. Never delete a store: that would erase people's trips.
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('trips')) req.result.createObjectStore('trips', { keyPath: 'id' })
    }
    req.onsuccess = () => {
      req.result.onversionchange = () => req.result.close()
      resolve(req.result)
    }
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(new Error('blocked'))
  })
}

/** Runs `work` in one transaction. Resolves only once the browser says it is saved. */
async function run(mode, work) {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('trips', mode)
      const req = work(tx.objectStore('trips'))
      tx.oncomplete = () => resolve(req?.result)
      tx.onabort = () => reject(tx.error ?? new Error('aborted'))
      tx.onerror = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export const listTrips = async () => (await run('readonly', (s) => s.getAll())).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
export const saveTrip = (trip) => run('readwrite', (s) => s.put({ ...trip, updatedAt: Date.now() }))
export const deleteTrip = (id) => run('readwrite', (s) => s.delete(id))
export const deleteAllTrips = () => run('readwrite', (s) => s.clear())

export function saveError(e) {
  if (e?.name === 'QuotaExceededError') return "This device is out of space for the app, so the trip wasn't saved. Remove some photos and try again."
  if (e?.message === 'unsupported' || e?.name === 'InvalidStateError' || e?.name === 'SecurityError') return "This browser is blocking storage, so trips can't be saved here. Private browsing often does this."
  return "The trip wasn't saved. Your entry is still on screen, so try again."
}

/** Shrinks a photo and redraws it, which also drops hidden data such as where it was taken. */
export async function preparePhoto(file) {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale)
  c.height = Math.round(img.height * scale)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82))
  if (!blob) throw new Error('photo')
  return blob
}

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
function fromDataUrl(url) {
  const bytes = Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0))
  return new Blob([bytes], { type: 'image/jpeg' })
}

export async function exportTrips(trips, { photos }) {
  const out = []
  for (const t of trips) out.push({ ...t, photos: photos ? await Promise.all((t.photos ?? []).map(toDataUrl)) : [] })
  return JSON.stringify({ kind: EXPORT_KIND, version: EXPORT_VERSION, exportedAt: new Date().toISOString(), photosIncluded: photos, trips: out })
}

const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '')
const number = (v, min, max) => (typeof v === 'number' && v >= min && v <= max ? v : null)
const choice = (v, set, fallback) => (typeof v === 'string' && Object.hasOwn(set, v) ? v : fallback)

/** A clean trip from anything, or null if it has no usable id and date. Unknown fields are dropped. */
export function readTrip(t) {
  if (!t || typeof t !== 'object' || !/^[\w-]{8,64}$/.test(t.id) || !/^\d{4}-\d{2}-\d{2}$/.test(t.date) || Number.isNaN(Date.parse(t.date))) return null
  const lat = number(t.lat, -90, 90)
  const lon = number(t.lon, -180, 180)
  const f = t.forecast && typeof t.forecast === 'object' ? t.forecast : null
  return {
    id: t.id,
    date: t.date,
    place: text(t.place, 200),
    lat: lon == null ? null : lat,
    lon: lat == null ? null : lon,
    outcome: choice(t.outcome, OUTCOMES, 'went'),
    hours: number(t.hours, 0, 48),
    species: text(t.species, 200),
    catches: number(t.catches, 0, 10000),
    conditions: text(t.conditions, 2000),
    difficulty: choice(t.difficulty, DIFFICULTY, ''),
    match: choice(t.match, MATCHES, ''),
    notes: text(t.notes, 10000),
    forecast: f && { paddle: number(f.paddle, 0, 100), bite: number(f.bite, 0, 100), verdict: text(f.verdict, 300), wind: number(f.wind, 0, 300), gusts: number(f.gusts, 0, 300), air: number(f.air, -100, 150), model: text(f.model, 40), at: number(f.at, 0, 1e11) },
    photos: (Array.isArray(t.photos) ? t.photos : []).filter((p) => p instanceof Blob || (typeof p === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p))).slice(0, MAX_PHOTOS),
    updatedAt: number(t.updatedAt, 0, 1e15) ?? 0,
  }
}

/**
 * Checks a backup file before anything is written.
 * A trip already on the device is replaced only by a newer copy of itself.
 */
export function readBackup(raw, existing) {
  let d
  try {
    d = JSON.parse(raw)
  } catch {
    throw new Error("That file isn't a Paddle & Cast backup.")
  }
  if (d?.kind !== EXPORT_KIND || !Array.isArray(d.trips)) throw new Error("That file isn't a Paddle & Cast backup.")
  if (!Number.isInteger(d.version) || d.version > EXPORT_VERSION) throw new Error('That backup is from a newer version of the app. Refresh this page and try again.')
  const have = new Map(existing.map((t) => [t.id, t.updatedAt]))
  const add = new Map()
  let skipped = 0
  let invalid = 0
  for (const t of d.trips) {
    const trip = readTrip(t)
    if (!trip) invalid++
    else if ((have.get(trip.id) ?? -1) >= trip.updatedAt || (add.get(trip.id)?.updatedAt ?? -1) >= trip.updatedAt) skipped++
    else add.set(trip.id, trip)
  }
  return { trips: [...add.values()], skipped, invalid }
}

/** Writes checked trips together, so a failure leaves the journal as it was. Keeps their edit dates. */
export function importTrips(trips) {
  const ready = trips.map((t) => ({ ...t, photos: t.photos.map((p) => (typeof p === 'string' ? fromDataUrl(p) : p)) }))
  return run('readwrite', (s) => {
    for (const t of ready) s.put(t)
  })
}

/** Ways the person's own trips suggest a different comfort setting. Never touches warnings. */
export function comfortHint(trips) {
  const rated = trips.filter((t) => t.outcome !== 'canceled' && t.difficulty)
  if (rated.length < 5) return null
  const share = (d) => rated.filter((t) => t.difficulty === d).length / rated.length
  if (share('hard') >= 0.5) return { to: 'relaxed', text: `${Math.round(share('hard') * 100)}% of your rated trips were harder than expected. Relaxed scores wind more strictly.` }
  return null
}
