import { COMFORT } from '../lib/scores.js'
import { fmtRange, fmtTime } from '../lib/time.js'
import { Paddle, Fish } from './icons.jsx'

const hours = (n) => `${n} ${n === 1 ? 'hour' : 'hours'}`

export function PlanSettings({ plan, onChange }) {
  const set = (k) => (e) => onChange({ ...plan, [k]: k === 'comfort' ? e.target.value : Number(e.target.value) })
  return (
    <details className="card mt-4 p-4">
      <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center gap-x-2 text-[1rem] font-semibold">
        Your trip <span className="font-normal text-ink-2">{hours(plan.tripHours)}, {hours(plan.marginHours)} to spare, {COMFORT[plan.comfort].label.toLowerCase()}</span>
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
      <p className="mt-3 text-[0.9375rem] text-ink-2">Relaxed scores wind most strictly. No setting turns off a warning. These choices stay on this device.</p>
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
      <div className="grid gap-3 min-[24em]:grid-cols-2">
        {items.map(([label, b, cls, icon]) => (
          <div key={label} className="rounded-2xl bg-raised px-4 py-3">
            <h3 className={`flex items-center gap-1.5 text-[0.9375rem] font-semibold ${cls}`} style={{ fontFamily: 'var(--font-sans)' }}>{icon}{label}</h3>
            <p className="mt-1 font-display text-[1.1875rem] font-bold leading-tight tabular">{b ? fmtRange(b.from, b.to, tz) : none}</p>
            {b && <p className="mt-1 text-[0.9375rem] text-ink-2 tabular">Launch by {fmtTime(b.leaveBy, tz, { short: true })}, ashore by {fmtTime(b.to, tz, { short: true })}. Scores {b.low === b.peak ? b.peak : `${b.low} to ${b.peak}`}.</p>}
          </div>
        ))}
      </div>
      {sun.dawn && sun.dusk && <p className="mt-3 text-[0.9375rem] text-ink-2 tabular">Enough light from {fmtTime(sun.dawn, tz)} to {fmtTime(sun.dusk, tz)}. Sunset is {fmtTime(sun.sunset, tz)}.</p>}
    </div>
  )
}
