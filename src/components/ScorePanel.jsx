import { scoreLabel } from '../lib/scores.js'

const TONE = { great: 'text-great', good: 'text-good', fair: 'text-fair', poor: 'text-poor' }
const DOT = { great: 'bg-great', good: 'bg-good', fair: 'bg-fair', poor: 'bg-poor' }

export function RatingChip({ of }) {
  const r = scoreLabel(of)
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[rgb(245_247_250/.06)] px-2.5 py-0.5 text-[0.9375rem] font-semibold ${TONE[r.tone]}`}>
      <span className={`h-2 w-2 rounded-full ${DOT[r.tone]}`} aria-hidden="true" />
      {r.word}
    </span>
  )
}

export function Reasons({ list }) {
  return (
    <ul className="space-y-2 text-[0.9375rem] leading-snug">
      {list.map((n) => (
        <li key={n.issue?.id ?? n.text} className="flex items-start gap-2">
          <span className={`mt-[0.4rem] h-2 w-2 shrink-0 ${n.good ? 'rounded-full bg-teal' : 'rotate-45 bg-poor'}`} aria-hidden="true" />
          <span className="text-ink">
            <span className="sr-only">{n.good ? 'Helps: ' : 'Hurts: '}</span>
            {n.issue?.url ? <a className="underline underline-offset-2" href={n.issue.url} target="_blank" rel="noopener">{n.text}</a> : n.text}
            {n.issue?.detail && <span className="block text-ink-2">{n.issue.detail}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}

/** One score with a threaded meter and what shaped it. Without a score it says so instead of showing a number. */
export function ScorePanel({ label, note, icon, of, color }) {
  const { score, reasons } = of
  const filled = Math.round((score ?? 0) / 5)
  const name = scoreLabel(of).word
  return (
    <section aria-label={`${label} Score`} className="card flex flex-col p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <h2 className="flex items-center gap-2 text-[1rem] font-semibold text-ink">
          <span style={{ color }}>{icon}</span>
          {label}
        </h2>
        <RatingChip of={of} />
      </div>
      {score == null ? (
        <p className="mt-3 font-display text-[1.5rem] font-bold leading-tight">{of.state === 'unknown' ? 'Not enough data' : name === 'Too dark' ? 'After dark' : 'No score'}</p>
      ) : (
        <>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-1 font-display text-[3.25rem] font-bold leading-none tabular">
            <span>{score}</span>
            <span className="whitespace-nowrap text-[1rem] font-semibold text-ink-2"><span aria-hidden="true">/100</span><span className="sr-only"> out of 100</span></span>
          </p>
          <div className="threads mt-4" aria-hidden="true">
            {Array.from({ length: 20 }, (_, i) => (
              <i key={i} style={i < filled ? { background: color, opacity: 0.55 + (i / 20) * 0.45 } : undefined} />
            ))}
          </div>
        </>
      )}
      {note && <p className="mt-2 text-[0.9375rem] text-ink-2">{note}</p>}
      <div className="mt-4">
        {reasons.length ? <Reasons list={reasons.slice(0, 3)} /> : <p className="text-[0.9375rem] text-ink-2">Nothing unusual this hour</p>}
        {reasons.length > 3 && (
          <details className="mt-2">
            <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.9375rem] font-semibold text-teal-soft">
              {reasons.length - 3} more {reasons.length === 4 ? 'reason' : 'reasons'}<span className="sr-only"> for the {label} Score</span>
            </summary>
            <Reasons list={reasons.slice(3)} />
          </details>
        )}
      </div>
    </section>
  )
}
