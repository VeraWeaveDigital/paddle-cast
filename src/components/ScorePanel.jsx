import { rating } from '../lib/scores.js'

const TONE = { great: 'text-great', good: 'text-good', fair: 'text-fair', poor: 'text-poor' }
const DOT = { great: 'bg-great', good: 'bg-good', fair: 'bg-fair', poor: 'bg-poor' }

export function RatingChip({ score, className = '' }) {
  const r = rating(score)
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[rgb(245_247_250/.06)] px-2.5 py-0.5 text-[13px] font-semibold ${TONE[r.tone]} ${className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[r.tone]}`} aria-hidden="true" />
      {r.word}
    </span>
  )
}

/** One big score with a threaded meter and the reasons behind it. */
export function ScorePanel({ label, icon, score, notes, color }) {
  const filled = Math.round(score / 5)
  const shown = notes.slice(0, 3)
  return (
    <section aria-label={`${label} score`} className="card flex flex-col p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink-2" style={{ fontFamily: 'var(--font-display)' }}>
          <span style={{ color }}>{icon}</span>
          {label}
        </h2>
        <RatingChip score={score} />
      </div>
      <p className="mt-2 font-display text-[56px] font-bold leading-none tabular sm:text-[64px]" aria-label={`${score} out of 100, ${rating(score).word}`}>
        {score}
        <span className="ml-1 text-lg font-semibold text-ink-3">/100</span>
      </p>
      <div className="threads mt-4" aria-hidden="true">
        {Array.from({ length: 20 }, (_, i) => (
          <i key={i} style={i < filled ? { background: color, opacity: 0.55 + (i / 20) * 0.45 } : undefined} />
        ))}
      </div>
      <ul className="mt-4 space-y-1.5 text-[14px] leading-snug">
        {shown.map((n) => (
          <li key={n.text} className="flex items-start gap-2">
            <span className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${n.good ? 'bg-teal' : 'bg-poor'}`} aria-hidden="true" />
            <span className={n.good ? 'text-ink' : 'text-ink-2'}>
              <span className="sr-only">{n.good ? 'Helps: ' : 'Hurts: '}</span>
              {n.text}
            </span>
          </li>
        ))}
        {!shown.length && <li className="text-ink-3">Nothing unusual this hour</li>}
      </ul>
    </section>
  )
}
