import { COMFORT } from '../lib/scores.js'
import { fmtRange, fmtTime } from '../lib/time.js'
import { Paddle, Fish } from './icons.jsx'

const hours = (n) => `${n} ${n === 1 ? 'hour' : 'hours'}`

export function PlanSettings({ plan, onChange }) {
  const set = (k) => (e) => onChange({ ...plan, [k]: k === 'comfort' ? e.target.value : Number(e.target.value) })
  return (
    <details className="card mt-4 px-4 py-2">
      <summary className="flex min-h-[44px] cursor-pointer items-center justify-between text-[1rem] font-semibold">
        <span className="flex flex-1 flex-wrap items-baseline justify-between gap-x-3">Your trip <span className="font-normal text-ink-2">{hours(plan.tripHours)}, {hours(plan.marginHours)} to spare</span></span>
      </summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-3">
        <label className="text-[0.9375rem] font-semibold">
          Time on the water
          <select className="field mt-1" value={plan.tripHours} onChange={set('tripHours')}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{hours(n)}</option>)}</select>
        </label>
        <label className="text-[0.9375rem] font-semibold">
          Spare time to get back
          <select className="field mt-1" value={plan.marginHours} onChange={set('marginHours')}>{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{hours(n)}</option>)}</select>
        </label>
        <label className="text-[0.9375rem] font-semibold">
          Wind comfort
          <select className="field mt-1" value={plan.comfort} onChange={set('comfort')}>{Object.entries(COMFORT).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}</select>
        </label>
      </div>
      <p className="mb-2 mt-3 text-[0.9375rem] text-ink-2">Relaxed scores wind most strictly. No setting turns off a warning. These choices stay on this device.</p>
    </details>
  )
}

export function BestTimes({ day }) {
  const { tz, best, sun } = day
  const none = day.hadWindow && !best.paddle ? 'Ended for today' : 'No suitable window found'
  const items = [
    ['Best kayaking', best.paddle, 'text-teal-soft', <Paddle key="p" width={18} height={18} />],
    ['Best kayak fishing', best.bite, 'text-blue-soft', <Fish key="f" width={18} height={18} />],
  ]
  return (
    <div>
      <ul className="grid gap-x-6 sm:grid-cols-2">
        {items.map(([label, b, cls, icon]) => (
          <li key={label} className="flex items-start gap-3 border-b border-[var(--line)] pb-4 last:mt-4 sm:last:mt-0">
            <span className={`badge mt-0.5 !h-10 !w-10 ${cls}`}>{icon}</span>
            <div className="flex-1">
              <h3 className="text-[0.9375rem] font-semibold text-ink-2" style={{ fontFamily: 'var(--font-sans)', letterSpacing: 0 }}>{label}</h3>
              <p className={`font-display text-[1.375rem] font-bold leading-tight tabular ${b ? '' : 'text-ink-2 !text-[1.125rem]'}`}>{b ? fmtRange(b.from, b.to, tz) : none}</p>
              {b && <p className="mt-0.5 text-[0.9375rem] text-ink-2 tabular">Launch by {fmtTime(b.leaveBy, tz, { short: true })}, ashore by {fmtTime(b.to, tz, { short: true })}. Scores {b.low === b.peak ? b.peak : `${b.low} to ${b.peak}`}.</p>}
            </div>
          </li>
        ))}
      </ul>
      {sun.dawn && sun.dusk && <p className="mt-3 text-[0.9375rem] text-ink-2 tabular">Enough light from {fmtTime(sun.dawn, tz)} to {fmtTime(sun.dusk, tz)}. Sunset is {fmtTime(sun.sunset, tz)}.</p>}
    </div>
  )
}
