import { fmtRange, fmtTime, fmtWeekday } from './time.js'
import { rating } from './scores.js'

/**
 * The answer at the top of the page: should I go, why, and when next.
 * `area` means no launch is chosen, so only the weather can be judged, not the water.
 * Go needs more than a good hour: the whole trip and the way back have to fit too.
 * @returns {{ tone: 'stop'|'caution'|'unknown'|'go', title: string, reason: string|null, next: string|null }}
 */
export function decide(days, day, row, isNow, { area = false } = {}) {
  const next = nextWindow(days, day, isNow ? row : null)
  const top = row?.paddle.issues[0]
  if (!row) return { tone: 'unknown', title: "This hour isn't in the forecast", reason: null, next }

  if (row.paddle.state === 'blocked') {
    const why = row.paddle.issues.filter((i) => i.level === 'block' && i.id !== 'dark')
    if (!why.length) {
      const ended = isNow && day.hadWindow && !day.best.paddle
      return { tone: 'stop', title: isNow ? 'Too dark to paddle now.' : 'Too dark to paddle.', reason: ended ? "Today's paddling window has ended." : null, next }
    }
    const serious = why.some((i) => ['ice', 'cold-water', 'freezing'].includes(i.id))
    return { tone: 'stop', title: serious ? 'Avoid launching.' : isNow ? 'Stay ashore right now.' : 'Stay ashore at this hour.', reason: `${why[0].title}. ${why[0].detail ?? ''}`.trim(), next }
  }
  if (row.paddle.state === 'unknown') return { tone: 'unknown', title: "We can't score this hour.", reason: `${top.title}. ${top.detail ?? ''}`.trim(), next }

  const word = rating(row.paddle.score).word
  const when = isNow ? ' right now' : ''
  if (word === 'Poor') return { tone: 'caution', title: `Rough paddling${when}.`, reason: row.paddle.reasons.filter((r) => !r.good)[0]?.text ?? null, next }
  const base = `${word} paddling${area ? ' weather' : ''}`
  if (row.paddle.state === 'caution') return { tone: 'caution', title: `${base}${when}, with cautions.`, reason: `${top.title}. ${top.detail ?? ''}`.trim(), next }
  if (isNow && day.cutShort) return { tone: 'caution', title: `${base} now, but not for long.`, reason: `Around ${fmtTime(day.cutShort.at, day.tz, { short: true })}, ${day.cutShort.text}. That's too soon for your trip and the way back.`, next }
  return { tone: word === 'Fair' ? 'caution' : 'go', title: `${base}${when}.`, reason: fishing(row), next }
}

function fishing(row) {
  const bite = row.bite.score
  if (bite == null) return null
  if (bite < 40) return 'Fishing may be slow.'
  return bite >= 60 ? 'Fishing conditions look good too.' : 'Fishing looks fair.'
}

function nextWindow(days, day, nowRow) {
  for (const d of days.slice(day.index)) {
    const w = d.best.paddle
    if (!w) continue
    if (nowRow && w.from < nowRow.t + 3600) return `This window lasts until ${fmtTime(w.to, d.tz, { short: true })}. Start by ${fmtTime(w.leaveBy, d.tz, { short: true })}.`
    const label = d.index === 0 ? 'Today' : fmtWeekday(d.start + 43200, d.tz)
    return `Next window: ${label} ${fmtRange(w.from, w.to, d.tz)}. Start by ${fmtTime(w.leaveBy, d.tz, { short: true })}.`
  }
  return 'No suitable window found in the next 3 days.'
}

/** The verdict for a whole day at one place, judged over its best window. */
export function decideDay(day) {
  const w = day.best.paddle
  if (!w) {
    const lit = day.rows.filter((r) => r.paddle.issues.every((i) => i.id !== 'dark'))
    const issues = lit.flatMap((r) => r.paddle.issues)
    const why = issues.find((i) => i.level !== 'caution') ?? issues.sort((a, b) => (a.cap ?? 100) - (b.cap ?? 100))[0]
    return { tone: 'stop', reason: `No good window${why ? `. ${why.title}` : ' long enough for your trip'}`, window: null }
  }
  const during = day.rows.filter((r) => r.t + 3600 > w.from && r.t < w.to)
  const caution = during.flatMap((r) => r.paddle.issues)[0]
  const top = during.reduce((a, b) => (b.paddle.score < a.paddle.score ? b : a))
  const reason = caution?.title ?? top.paddle.reasons.find((r) => (w.low >= 60 ? r.good : !r.good))?.text ?? null
  return { tone: caution || w.low < 60 ? 'caution' : 'go', reason, window: w }
}
