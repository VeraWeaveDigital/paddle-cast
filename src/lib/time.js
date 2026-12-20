// All times are unix seconds. `offset` is the location's UTC offset in seconds,
// so the app shows the water's local time even if the phone is elsewhere.

const shifted = (t, offset) => new Date((t + offset) * 1000)

export function fmtTime(t, offset, { short = false } = {}) {
  const d = shifted(t, offset)
  let h = d.getUTCHours()
  const m = d.getUTCMinutes()
  const ap = h < 12 ? 'AM' : 'PM'
  h = h % 12 || 12
  if (short && m === 0) return `${h} ${ap}`
  return `${h}:${String(m).padStart(2, '0')} ${ap}`
}

export function fmtHour(t, offset) {
  const h = shifted(t, offset).getUTCHours()
  if (h === 0) return '12a'
  if (h === 12) return '12p'
  return h < 12 ? `${h}a` : `${h - 12}p`
}

export function fmtRange(a, b, offset) {
  const ap = (t) => (shifted(t, offset).getUTCHours() < 12 ? 'AM' : 'PM')
  const s = fmtTime(a, offset, { short: true })
  const e = fmtTime(b, offset, { short: true })
  return ap(a) === ap(b) ? `${s.replace(/ (AM|PM)$/, '')}–${e}` : `${s}–${e}`
}

/** Unix seconds of local midnight for the day `dayIndex` days from today (0 = today). */
export function dayStart(offset, dayIndex = 0, now = Date.now() / 1000) {
  const d = shifted(now, offset)
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + dayIndex) / 1000 - offset
}

export function fmtDay(t, offset) {
  return shifted(t, offset).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC' })
}
export function fmtWeekday(t, offset) {
  return shifted(t, offset).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })
}
