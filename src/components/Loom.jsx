import { useRef } from 'react'
import { fmtHour, fmtTime, fmtRange } from '../lib/time.js'
import { scoreLabel } from '../lib/scores.js'

const HALF = 72

const spoken = (name, s) => `${name} ${s.score == null ? '' : `${s.score} `}${scoreLabel(s).word}`
const isDark = (r) => r.paddle.issues.some((i) => i.id === 'dark')
/** Blocked by more than darkness. */
const isStop = (r) => r.paddle.state === 'blocked' && r.paddle.issues.some((i) => i.level === 'block' && i.id !== 'dark')

function Bar({ row, of, color }) {
  if (of.score != null) return <div className={`loom-bar ${color}`} style={{ height: Math.max(4, (of.score / 100) * (HALF - 6)) }} />
  if (row.paddle.state === 'unknown') return <div className="loom-bar h-[14px] border border-fair" />
  return isStop(row) ? <div className="loom-bar loom-stop h-[14px]" /> : null
}

/**
 * The day at a glance. Paddle scores rise above the waterline, Bite scores hang below it,
 * one column per hour. Hours to avoid get a striped stub instead of a bar.
 */
export function Loom({ day, selected, onSelect, now }) {
  const ref = useRef(null)
  const { rows, start, end, tz } = day
  const pct = (t) => `${Math.max(0, Math.min(100, ((t - start) / (end - start)) * 100))}%`

  const onKeyDown = (e) => {
    const n = { ArrowRight: Math.min(rows.length - 1, selected + 1), ArrowLeft: Math.max(0, selected - 1), Home: 0, End: rows.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    onSelect(n)
    ref.current.children[n].focus()
  }

  return (
    <div>
      <div className="flex justify-between text-[0.875rem] font-semibold" aria-hidden="true"><span className="text-teal-soft">Paddle</span></div>
      <div className="relative mt-1" style={{ height: HALF * 2 + 2 }}>
        <div className="absolute inset-x-0 h-[2px] rounded bg-[rgb(95_216_234/.35)]" style={{ top: HALF }} aria-hidden="true" />
        {now >= start && now < end && (
          <div className="pointer-events-none absolute inset-y-[-6px] z-10 w-px bg-ink/70" style={{ left: pct(now) }} aria-hidden="true">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-ink" />
          </div>
        )}
        <div
          ref={ref}
          role="group"
          aria-label="Scores by hour. Use the left and right arrow keys to change the hour."
          className="absolute inset-0 grid gap-[2px]"
          style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0,1fr))` }}
          onKeyDown={onKeyDown}
        >
          {rows.map((r, i) => (
            <button
              key={r.t}
              type="button"
              className={`loom-col outline-offset-0 ${isDark(r) ? 'is-dark' : ''}`}
              aria-pressed={i === selected}
              tabIndex={i === selected ? 0 : -1}
              aria-label={`${fmtTime(r.t, tz, { short: true })}: ${spoken('Paddle', r.paddle)}, ${spoken('Bite', r.bite)}`}
              onClick={() => onSelect(i)}
            >
              <span className="flex w-full items-end justify-center" style={{ height: HALF }}><Bar row={r} of={r.paddle} color="bg-teal" /></span>
              <span className="h-[2px]" />
              <span className="flex w-full items-start justify-center" style={{ height: HALF }}>{r.bite.score != null && <Bar row={r} of={r.bite} color="bg-blue" />}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="text-[0.875rem] font-semibold text-blue-soft" aria-hidden="true">Bite</div>

      <div className="relative mt-1 h-5 text-[0.8125rem] text-ink-2 tabular" aria-hidden="true">
        {rows.map((r, i) =>
          i % 4 === 0 ? (
            <span key={r.t} className="absolute -translate-x-1/2" style={{ left: `${((i + 0.5) / rows.length) * 100}%` }}>{fmtHour(r.t, tz)}</span>
          ) : null,
        )}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.875rem] text-ink-2">
        {rows.some(isStop) && <li className="flex items-center gap-2"><span className="loom-stop inline-block h-3 w-3 rounded-sm" aria-hidden="true" />Don't go</li>}
        {rows.some((r) => r.paddle.state === 'unknown') && <li className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm border border-fair" aria-hidden="true" />Not enough data</li>}
        <li className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-sm border border-[var(--line-2)] bg-black/40" aria-hidden="true" />Dark</li>
      </ul>

      <details className="mt-3">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.9375rem] font-semibold text-teal-soft">Moon feeding times</summary>
        <p className="text-[0.9375rem] text-ink-2">Some anglers plan around the moon. The evidence is thin, so these only nudge the Bite Score.</p>
        <ul className="mt-2 space-y-1 text-[0.9375rem] text-ink-2">
          {day.windows.map((w) => (
            <li key={w.t} className="tabular">
              <span className="font-semibold text-ink">{w.kind === 'major' ? 'Major' : 'Minor'}</span> {fmtRange(w.from, w.to, tz)}, {w.what.toLowerCase()}
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
