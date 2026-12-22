import { useMemo } from 'react'
import { buildDay } from '../lib/model.js'
import { decideDay } from '../lib/decision.js'
import { fmtRange, fmtWeekday } from '../lib/time.js'
import { appleMapsUrl, googleMapsUrl } from '../lib/geo.js'
import { Chevron, Directions } from './icons.jsx'
import { miles, subline } from './WaterNearby.jsx'
import { ToneChip } from './Tone.jsx'

const action = 'btn btn-tint flex-1 !min-w-max whitespace-nowrap !px-3'
const RANK = { go: 0, caution: 1, unknown: 2, stop: 3 }

/** Three launches to consider on the next day with a usable window, best first. */
export function BestPlaces({ weather, day, compared, looking, plan, now, onSpot }) {
  const ranked = useMemo(
    () =>
      compared
        ?.map(({ launch, water, alerts }) => ({ launch, ...decideDay(buildDay(weather, launch, day.index, { ...plan, alerts, water, now })) }))
        .sort((a, b) => RANK[a.tone] - RANK[b.tone] || (b.window?.low ?? 0) - (a.window?.low ?? 0) || a.launch.mi - b.launch.mi)
        .slice(0, 3),
    [weather, day.index, compared, plan, now],
  )
  const when = day.index === 0 ? 'today' : `on ${fmtWeekday(day.start + 43200, day.tz)}`
  if (ranked?.length === 0 && !looking) return null
  const good = ranked?.some((r) => r.tone !== 'stop')
  return (
    <section aria-labelledby="best-h" className="mt-8">
      <h2 id="best-h" className="text-[1.5rem] font-bold">{ranked?.length && !good ? `Nearby launches ${when}` : `Best places ${when}`}</h2>
      {!ranked?.length ? (
        <div role="status" className="mt-3">
          <p className="text-[0.9375rem] text-ink-2">Comparing launches near you.</p>
          <div className="skeleton mt-3 h-[150px] !rounded-[22px]" />
        </div>
      ) : (
        <>
          <ol className="mt-3 grid gap-3 sm:grid-cols-3">
            {ranked.map(({ launch: p, tone, reason, window: w }) => (
              <li key={p.id} className="card flex flex-col gap-3 p-4">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-[1.125rem] font-bold leading-snug [overflow-wrap:anywhere]">{p.name}</h3>
                    <ToneChip tone={tone} />
                  </div>
                  <p className="mt-1 text-[0.9375rem] tabular">{w ? <><span className="font-semibold">{fmtRange(w.from, w.to, day.tz)}</span>. </> : null}{reason && `${reason}.`}</p>
                  <p className={`mt-1 text-[0.9375rem] ${p.access === 'public' ? 'text-ink-2' : 'text-fair'}`}>{miles(p.mi)} · {subline(p)}</p>
                </div>
                <div className="mt-auto space-y-1">
                <div className="flex flex-wrap gap-2">
                  <a className={action} href={googleMapsUrl(p.lat, p.lon)} target="_blank" rel="noopener" aria-label={`Google Maps directions to ${p.name}`}><Directions width={16} height={16} />Google Maps</a>
                  <a className={action} href={appleMapsUrl(p.lat, p.lon)} target="_blank" rel="noopener" aria-label={`Apple Maps directions to ${p.name}`}><Directions width={16} height={16} />Apple Maps</a>
                </div>
                  <button type="button" className="-mb-2 flex min-h-[44px] w-full items-center justify-between text-[0.9375rem] font-semibold text-teal-soft hover:text-ink" onClick={() => onSpot(p)} aria-label={`Conditions at this launch: ${p.name}`}>Conditions at this launch<Chevron width={18} height={18} /></button>
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-[0.9375rem] text-ink-2">Compared from the {compared.length} nearest waters with a launch on our lists. They share one area forecast, and many small lakes have no water readings.</p>
        </>
      )}
    </section>
  )
}
