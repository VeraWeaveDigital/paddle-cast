// All times are unix seconds. `tz` is the water's own IANA time zone (like "America/Chicago"),
// so the app shows local time at the launch, even if the phone is elsewhere, and survives clock changes.

const formatters = new Map()
function formatter(tz) {
  if (!formatters.has(tz)) {
    formatters.set(
      tz,
      new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }),
    )
  }
  return formatters.get(tz)
}

/** Wall clock at the water: { year, month, day, hour, minute }. */
export function wall(t, tz) {
  const o = {}
  for (const p of formatter(tz).formatToParts(new Date(t * 1000))) if (p.type !== 'literal') o[p.type] = +p.value
  return o
}

function offsetAt(t, tz) {
  const w = wall(t, tz)
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute) / 1000 - Math.floor(t / 60) * 60
}

/** Unix seconds of local midnight, `dayIndex` days from the local day containing `now`. */
export function dayStart(tz, dayIndex = 0, now = Date.now() / 1000) {
  const w = wall(now, tz)
  const utcMidnight = Date.UTC(w.year, w.month - 1, w.day + dayIndex) / 1000
  // The offset can differ between now and that midnight, so settle it in two passes.
  const first = utcMidnight - offsetAt(utcMidnight, tz)
  return utcMidnight - offsetAt(first, tz)
}

export function fmtTime(t, tz, { short = false } = {}) {
  const { hour, minute } = wall(t, tz)
  const ap = hour < 12 ? 'AM' : 'PM'
  const h = hour % 12 || 12
  return short && minute === 0 ? `${h} ${ap}` : `${h}:${String(minute).padStart(2, '0')} ${ap}`
}

export function fmtHour(t, tz) {
  const { hour: h } = wall(t, tz)
  if (h === 0) return '12a'
  if (h === 12) return '12p'
  return h < 12 ? `${h}a` : `${h - 12}p`
}

export function fmtRange(a, b, tz) {
  const s = fmtTime(a, tz, { short: true })
  const e = fmtTime(b, tz, { short: true })
  return s.slice(-2) === e.slice(-2) ? `${s.slice(0, -3)}–${e}` : `${s}–${e}`
}

export const fmtDay = (t, tz) => new Date(t * 1000).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: tz })
export const fmtWeekday = (t, tz) => new Date(t * 1000).toLocaleDateString('en-US', { weekday: 'short', timeZone: tz })

export function fmtAge(seconds) {
  const m = Math.max(0, Math.round(seconds / 60))
  if (m < 60) return m <= 1 ? 'just now' : `${m} min ago`
  const h = Math.round(m / 60)
  return h < 48 ? `${h} hr ago` : `${Math.round(h / 24)} days ago`
}

/** "2 hr 10 min" */
export function fmtSpan(seconds) {
  const m = Math.max(0, Math.floor(seconds / 60))
  const h = Math.floor(m / 60)
  return [h > 0 && `${h} hr`, (m % 60 > 0 || h === 0) && `${m % 60} min`].filter(Boolean).join(' ')
}
