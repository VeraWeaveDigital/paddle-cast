import { fmtAge } from '../lib/time.js'

const KIND = { river: 'River or stream', lake: 'Lake or pond', 'large-lake': 'Large lake', 'great-lake': 'Great Lake', coast: 'Tidal or coastal water', unknown: 'Water type unknown' }

function Reading({ r, now, children }) {
  return (
    <>
      <span className="font-semibold text-ink">{children}</span>
      <span className="block text-ink-2">
        <a className="underline underline-offset-2" href={r.url} target="_blank" rel="noopener">{r.station}</a>, USGS, {r.miles.toFixed(1)} mi away, {fmtAge(now - r.t)}{r.provisional && ', provisional'}
      </span>
    </>
  )
}

/** What official gauges and forecasts say about the chosen water, and what nobody checked. */
export function SpotCard({ spot, status, body, now, onBack, backTo }) {
  const wave = body?.waves?.find((v) => now >= v.from && now < v.to)
  return (
    <section className="card mt-5 p-4 sm:p-5" aria-label={`Water at ${spot.name}`}>
      <h2 className="text-[1.125rem] font-bold">{body ? KIND[body.kind] : 'The water here'}</h2>
      {status === 'loading' && <p className="mt-1 text-[0.9375rem] text-ink-2" role="status">Looking for official water readings.</p>}
      {body && (
        <dl className="mt-2 space-y-2 text-[0.9375rem] [&_dt]:text-ink-2">
          <div>
            <dt>Water temperature</dt>
            <dd>
              {body.temperature ? (
                <><Reading now={now} r={body.temperature}>{Math.round(body.temperature.fahrenheit)}° at the gauge</Reading><span className="block text-ink-2">One gauge can't speak for the whole water.</span></>
              ) : (
                <span className="font-semibold">No recent reading for this water</span>
              )}
              {!body.temperature && body.nearby && <span className="mt-1 block"><Reading now={now} r={body.nearby}>Different water nearby: {Math.round(body.nearby.fahrenheit)}°</Reading><span className="block text-ink-2">Shown for context. Not used in the score.</span></span>}
            </dd>
          </div>
          {body.kind === 'river' && (
            <div>
              <dt>River flow</dt>
              <dd>
                {body.flow ? (
                  <Reading now={now} r={body.flow}>
                    {Math.round(body.flow.value).toLocaleString('en-US')} cubic feet per second{body.flow.change != null && `, ${Math.abs(body.flow.change) < 0.05 ? 'steady' : `${body.flow.change > 0 ? 'up' : 'down'} ${Math.round(Math.abs(body.flow.change) * 100)}%`} in a day`}
                  </Reading>
                ) : (
                  <span className="font-semibold">No matching gauge found</span>
                )}
                <span className="block text-ink-2">River current and hazards unverified.</span>
              </dd>
            </div>
          )}
          {(body.kind === 'great-lake' || body.kind === 'coast') && (
            <div>
              <dt>Waves now</dt>
              <dd className="font-semibold">{wave ? `About ${wave.feet.toFixed(1)} ft, National Weather Service` : 'No forecast for this spot'}</dd>
            </div>
          )}
          {body.failed.length > 0 && <p role="status" className="text-fair">Didn't load: {body.failed.join(', ')}.</p>}
        </dl>
      )}
      <button type="button" className="btn btn-quiet mt-3" onClick={onBack}>Back to {backTo}</button>
    </section>
  )
}
