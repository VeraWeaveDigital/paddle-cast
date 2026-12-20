import { useRef } from 'react'
import { fmtHour, fmtTime, fmtRange } from '../lib/time.js'
import { rating, compass } from '../lib/scores.js'
import { sunAltitude } from '../lib/solunar.js'

const HALF = 72

/**
 * The day at a glance. Paddle scores rise above the waterline, Bite scores hang below it,
 * one column per hour. Feeding windows and sun times sit on tracks underneath.
 */
export function Loom({ day, loc, selected, onSelect, isToday }) {
  const ref = useRef(null)
  const { rows, start, offset } = day
  const pct = (t) => `${Math.max(0, Math.min(100, ((t - start) / 86400) * 100))}%`
  const now = Date.now() / 1000
  const sel = rows[selected]

  const onKey = (e) => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const n = e.key === 'Home' ? 0 : rows.length - 1
      onSelect(n)
      ref.current?.querySelectorAll('button')[n]?.focus()
    }
    if (!k) return
    e.preventDefault()
    const n = Math.max(0, Math.min(rows.length - 1, selected + k))
    onSelect(n)
    ref.current?.querySelectorAll('button')[n]?.focus()
  }

  return (
    <div>
      <div className="relative" style={{ height: HALF * 2 + 2 }}>
        {/* waterline */}
        <div className="absolute inset-x-0 h-[2px] rounded bg-[rgb(95_216_234/.35)]" style={{ top: HALF }} aria-hidden="true" />
        <div className="pointer-events-none absolute left-0 text-[11px] font-semibold text-teal-soft" style={{ top: 2 }} aria-hidden="true">Paddle</div>
        <div className="pointer-events-none absolute left-0 text-[11px] font-semibold text-blue-soft" style={{ bottom: 2 }} aria-hidden="true">Bite</div>

        {isToday && now >= start && now < start + 86400 && (
          <div className="pointer-events-none absolute inset-y-[-6px] z-10 w-px bg-ink/70" style={{ left: pct(now) }} aria-hidden="true">
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-ink" />
          </div>
        )}

        <div ref={ref} role="group" aria-label="Hourly scores. Use left and right arrow keys to move between hours." className="absolute inset-0 grid grid-cols-24 gap-[2px]" style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0,1fr))` }} onKeyDown={onKey}>
          {rows.map((r, i) => {
            const dark = sunAltitude(r.t + 1800, loc.lat, loc.lon) < -6
            return (
              <button
                key={r.t}
                type="button"
                className="loom-col outline-offset-0"
                aria-pressed={i === selected}
                tabIndex={i === selected ? 0 : -1}
                aria-label={`${fmtTime(r.t, offset, { short: true })}: Paddle ${r.paddle.score} ${rating(r.paddle.score).word}, Bite ${r.bite.score} ${rating(r.bite.score).word}`}
                onClick={() => onSelect(i)}
                style={dark && i !== selected ? { background: 'rgb(0 0 0 / .22)' } : undefined}
              >
                <div className="flex w-full flex-1 items-end justify-center" style={{ height: HALF }}>
                  <div className="loom-bar bg-teal" style={{ height: Math.max(4, (r.paddle.score / 100) * (HALF - 6)), opacity: dark ? 0.45 : 1 }} />
                </div>
                <div className="h-[2px]" />
                <div className="flex w-full flex-1 items-start justify-center" style={{ height: HALF }}>
                  <div className="loom-bar bg-blue" style={{ height: Math.max(4, (r.bite.score / 100) * (HALF - 6)), opacity: dark ? 0.6 : 1 }} />
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* hour labels */}
      <div className="relative mt-1.5 h-4 text-[11px] text-ink-3 tabular" aria-hidden="true">
        {rows.map((r, i) =>
          i % 3 === 0 ? (
            <span key={r.t} className="absolute -translate-x-1/2" style={{ left: `${((i + 0.5) / rows.length) * 100}%` }}>
              {fmtHour(r.t, offset)}
            </span>
          ) : null,
        )}
      </div>

      {/* feeding windows */}
      <div className="mt-4">
        <p className="mb-1.5 text-[12px] font-semibold text-ink-3">Feeding windows</p>
        <div className="relative h-7 rounded-lg bg-[rgb(245_247_250/.04)]">
          {day.windows.map((w) => (
            <div
              key={w.t}
              className={`absolute inset-y-0 grid place-items-center overflow-hidden rounded-md text-[10px] font-semibold ${w.kind === 'major' ? 'bg-blue/45 text-ink' : 'bg-blue/20 text-blue-soft'}`}
              style={{ left: pct(w.from), width: `calc(${pct(w.to)} - ${pct(w.from)})` }}
              title={`${w.kind === 'major' ? 'Major' : 'Minor'}: ${w.what}, ${fmtRange(w.from, w.to, offset)}`}
            >
              {w.kind === 'major' && <span className="truncate px-1">Major</span>}
            </div>
          ))}
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-2">
          {day.windows.map((w) => (
            <li key={w.t} className="tabular">
              <span className={w.kind === 'major' ? 'font-semibold text-ink' : ''}>{w.kind === 'major' ? 'Major' : 'Minor'}</span> {fmtRange(w.from, w.to, offset)}
              <span className="text-ink-3"> · {w.what.toLowerCase()}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* readout for the selected hour */}
      {sel && (
        <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl bg-raised px-4 py-3 text-[14px]" aria-live="polite">
          <span className="font-display font-semibold">{fmtTime(sel.t, offset, { short: true })}</span>
          <span><span className="text-teal-soft">Paddle</span> {sel.paddle.score} {rating(sel.paddle.score).word}</span>
          <span><span className="text-blue-soft">Bite</span> {sel.bite.score} {rating(sel.bite.score).word}</span>
          <span className="text-ink-2 tabular">{Math.round(sel.temperature_2m)}° · {Math.round(sel.wind_speed_10m)} mph {compass(sel.wind_direction_10m)}</span>
        </div>
      )}
    </div>
  )
}
