const HOUR = 3600
/** Never call a stretch "best" if it is only Poor. */
const MIN_SCORE = 40

/**
 * The best stretch of a day for a trip of `tripHours`, with `marginHours` spare to get back.
 *
 * Hours count only if they are scored, unblocked, next to each other in the data, and in daylight.
 * A trip is judged by its worst hour, then by its average, so one great hour can't hide a bad one.
 * The winner grows to take in neighbors nearly as good. Ties go to the longer stretch, then the earlier.
 * Times are [from, to): `to` is when to be ashore, already leaving the margin before conditions end.
 *
 * @returns {{ from: number, to: number, low: number, peak: number, leaveBy: number } | null}
 */
export function bestWindow(rows, { key = 'paddle', tripHours = 2, marginHours = 1, now = 0, first, last }) {
  const trip = tripHours * HOUR
  const found = []
  for (const run of runs(rows)) {
    const from = Math.max(run[0].t, first ?? run[0].t, now)
    const ashore = Math.min(run[run.length - 1].t + HOUR, last ?? Infinity) - marginHours * HOUR
    const hours = run.filter((r) => r.t + HOUR > from && r.t < ashore).map((r) => ({ from: Math.max(r.t, from), to: Math.min(r.t + HOUR, ashore), score: r[key].score }))
    let best = null
    for (let a = 0, b = 0; a < hours.length; a++) {
      while (b < hours.length && hours[b].to - hours[a].from < trip) b++
      if (b === hours.length) break
      const scores = hours.slice(a, b + 1).map((h) => h.score)
      const low = Math.min(...scores)
      const mean = scores.reduce((s, v) => s + v, 0) / scores.length
      if (low >= MIN_SCORE && (!best || low > best.low || (low === best.low && mean > best.mean))) best = { a, b, low, mean }
    }
    if (!best) continue
    const floor = Math.max(MIN_SCORE, best.low - 8)
    let { a, b } = best
    while (a > 0 && hours[a - 1].score >= floor) a--
    while (b < hours.length - 1 && hours[b + 1].score >= floor) b++
    const inside = hours.slice(a, b + 1).map((h) => h.score)
    found.push({ rank: best, from: hours[a].from, to: hours[b].to, low: Math.min(...inside), peak: Math.max(...inside), leaveBy: hours[b].to - trip })
  }
  found.sort((x, y) => y.rank.low - x.rank.low || y.rank.mean - x.rank.mean || y.to - y.from - (x.to - x.from) || x.from - y.from)
  if (!found.length) return null
  const { from, to, low, peak, leaveBy } = found[0]
  return { from, to, low, peak, leaveBy }
}

/** Unbroken runs of hours fit for a kayak. A missing hour always ends a run. */
function runs(rows) {
  const out = []
  let cur = []
  for (const r of rows) {
    if (r.paddle.score == null || r.paddle.score < MIN_SCORE) {
      if (cur.length) out.push(cur)
      cur = []
      continue
    }
    if (cur.length && r.t !== cur[cur.length - 1].t + HOUR) {
      out.push(cur)
      cur = []
    }
    cur.push(r)
  }
  if (cur.length) out.push(cur)
  return out
}
