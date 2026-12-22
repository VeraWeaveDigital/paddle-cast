import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchWeather, weatherCredit } from './lib/weather/index.js'
import { fetchWater, cachedWater, geocodeZip, getPosition, reverseName } from './lib/api.js'
import { buildDay, currentRowIndex } from './lib/model.js'
import { fmtDay, fmtRange, fmtTime, fmtWeekday } from './lib/time.js'
import { rating } from './lib/scores.js'
import { isFreezing, offReason } from './lib/cold.js'
import { Mark, VeraWeaveCredit } from './components/Brand.jsx'
import { LocationPicker } from './components/LocationPicker.jsx'
import { ScorePanel } from './components/ScorePanel.jsx'
import { Loom } from './components/Loom.jsx'
import { Conditions } from './components/Conditions.jsx'
import { WaterNearby } from './components/WaterNearby.jsx'
import { FrozenScene } from './components/FrozenScene.jsx'
import { Pin, Refresh, Close, Paddle, Fish } from './components/icons.jsx'

const KEY = 'paddlecast.location.v1'
const COLD_KEY = 'paddlecast.coldseen.v1'
const coldSeen = (id) => {
  try {
    return localStorage.getItem(COLD_KEY) === id
  } catch {
    return false
  }
}
const markColdSeen = (id) => {
  try {
    localStorage.setItem(COLD_KEY, id)
  } catch {
    /* private mode */
  }
}
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null
  } catch {
    return null
  }
}
const save = (v) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(v))
  } catch {
    /* private mode */
  }
}

const GPS_ERR = {
  denied: 'Location is turned off for this site. Allow it in your browser settings, or enter a zip code.',
  unavailable: "Your phone couldn't get a GPS fix. Try again outside, or enter a zip code.",
  unsupported: "This browser can't share location. Enter a zip code instead.",
}

// A link ending in ?zip=55401 opens on that place without changing the visitor's saved one.
const linkedZip = new URLSearchParams(window.location.search).get('zip')?.match(/^\d{5}$/)?.[0]

export default function App() {
  const [loc, setLoc] = useState(() => (linkedZip ? null : load()))
  const [weather, setWeather] = useState(null)
  const [wStatus, setWStatus] = useState('idle')
  const [water, setWater] = useState(null)
  const [waterStatus, setWaterStatus] = useState('idle')
  const [dayIndex, setDayIndex] = useState(0)
  const [selected, setSelected] = useState(null)
  const [busy, setBusy] = useState(linkedZip ? 'zip' : null)
  const [pickErr, setPickErr] = useState(null)
  const [sheet, setSheet] = useState(false)
  const [coldClosed, setColdClosed] = useState(null)

  const loadWeather = useCallback(async (l) => {
    setWStatus('loading')
    try {
      setWeather(await fetchWeather(l.lat, l.lon))
      setWStatus('ready')
    } catch {
      setWStatus('error')
    }
  }, [])
  const loadWater = useCallback(async (l) => {
    const hit = cachedWater(l.lat, l.lon)
    if (hit) {
      setWater(hit)
      setWaterStatus('ready')
      return
    }
    setWaterStatus('loading')
    try {
      setWater(await fetchWater(l.lat, l.lon))
      setWaterStatus('ready')
    } catch {
      setWaterStatus('error')
    }
  }, [])

  useEffect(() => {
    if (!loc) return
    setWeather(null)
    setSelected(null)
    setDayIndex(0)
    loadWeather(loc)
    loadWater(loc)
  }, [loc, loadWeather, loadWater])

  useEffect(() => {
    if (!linkedZip) return
    geocodeZip(linkedZip)
      .then((r) => setLoc({ lat: r.lat, lon: r.lon, name: r.name, source: 'zip', zip: r.zip }))
      .catch(() => setPickErr(`We couldn't look up ${linkedZip}. Try again, or use your location.`))
      .finally(() => setBusy(null))
  }, [])

  // Refresh the forecast when the app comes back to the foreground after a while.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible' && loc && weather && Date.now() - weather.fetchedAt > 30 * 60 * 1000) loadWeather(loc)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [loc, weather, loadWeather])

  const choose = (l) => {
    save(l)
    setLoc(l)
    setSheet(false)
    setPickErr(null)
  }

  const useGps = async () => {
    setBusy('gps')
    setPickErr(null)
    try {
      const p = await getPosition()
      const name = (await reverseName(p.lat, p.lon)) || 'Your location'
      choose({ ...p, name, source: 'gps' })
    } catch (e) {
      setPickErr(GPS_ERR[e.message] || GPS_ERR.unavailable)
    } finally {
      setBusy(null)
    }
  }
  const useZip = async (zip) => {
    setBusy('zip')
    setPickErr(null)
    try {
      const r = await geocodeZip(zip)
      choose({ lat: r.lat, lon: r.lon, name: r.name, source: 'zip', zip: r.zip })
    } catch (e) {
      setPickErr(e.message === 'not-found' ? `We couldn't find “${zip}”. Check the zip code and try again.` : 'The zip code lookup didn’t answer. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const day = useMemo(() => (weather && loc ? buildDay(weather, loc, dayIndex) : null), [weather, loc, dayIndex])
  const days = useMemo(() => (weather && loc ? [0, 1, 2].map((i) => buildDay(weather, loc, i)) : []), [weather, loc])

  const nowIdx = day && dayIndex === 0 ? currentRowIndex(day) : -1
  const defaultIdx = day ? (nowIdx >= 0 ? nowIdx : day.rows.reduce((b, r, i, a) => (r.paddle.score > a[b].paddle.score ? i : b), 0)) : 0
  const sel = selected ?? defaultIdx
  const row = day?.rows[sel]
  const freezingNow = nowIdx >= 0 && isFreezing(day.rows[nowIdx])

  // The frozen pop-up shows once per place per day. The headline carries the message after that.
  const today = days[0]
  const nowRow = today?.rows[currentRowIndex(today)]
  const coldId = today && loc ? `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}@${today.start}` : null
  const showCold = !sheet && nowRow && (today.cold.off || isFreezing(nowRow)) && coldClosed !== coldId && !coldSeen(coldId)
  const closeCold = useCallback(() => {
    markColdSeen(coldId)
    setColdClosed(coldId)
  }, [coldId])

  if (!loc) return <Welcome onGps={useGps} onZip={useZip} busy={busy} error={pickErr} />

  return (
    <div className="min-h-dvh pb-[env(safe-area-inset-bottom)]">
      <header className="weave border-b border-[var(--line)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <Mark size={34} />
            <span className="whitespace-nowrap font-display text-[18px] font-bold tracking-tight sm:text-[19px]">Paddle &amp; Cast</span>
          </div>
          <button className="btn btn-quiet !min-h-[40px] min-w-0 !px-3 text-[14px]" onClick={() => setSheet(true)} aria-label={`Location: ${loc.name}. Change location`}>
            <Pin width={16} height={16} className="shrink-0 text-teal-soft" />
            <span className="truncate">{loc.name}</span>
          </button>
        </div>

        <div className="mx-auto max-w-5xl px-4 pb-6 pt-3 sm:px-6 sm:pb-8">
          {wStatus === 'error' ? (
            <ErrorBlock onRetry={() => loadWeather(loc)} />
          ) : !day ? (
            <HeroSkeleton />
          ) : (
            <div className="rise">
              <p className="text-[14px] text-ink-2">{fmtDay(day.start + 43200, day.offset)}</p>
              <h1 className="mt-1 max-w-[22ch] text-[30px] font-bold leading-[1.08] sm:text-[42px]">{headline(day, freezingNow && nowIdx === sel)}</h1>
              <ColdNote day={day} row={row} place={loc.name} />
              <p className="mt-6 flex items-center justify-between text-[13px] font-semibold text-ink-3">
                <span>
                  {nowIdx === sel ? 'Right now' : `${fmtWeekday(row.t, day.offset)} at ${fmtTime(row.t, day.offset, { short: true })}`}
                </span>
                {nowIdx >= 0 && nowIdx !== sel && (
                  <button className="text-teal-soft underline underline-offset-2" onClick={() => setSelected(nowIdx)}>
                    Back to now
                  </button>
                )}
              </p>
              <div className="mt-2 grid grid-cols-2 gap-3">
                <ScorePanel label="Paddle" icon={<Paddle width={18} height={18} />} color="#00B8D4" score={row.paddle.score} notes={row.paddle.notes} />
                <ScorePanel label="Bite" icon={<Fish width={18} height={18} />} color="#4285F4" score={row.bite.score} notes={row.bite.notes} />
              </div>
            </div>
          )}
        </div>
      </header>

      {day && (
        <main className="mx-auto max-w-5xl space-y-10 px-4 py-8 sm:px-6">
          <section aria-labelledby="day-h">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="day-h" className="text-[22px] font-bold">Hour by hour</h2>
              <div className="flex gap-1.5" role="tablist" aria-label="Day">
                {days.map((d, i) => (
                  <button
                    key={d.start}
                    role="tab"
                    aria-selected={dayIndex === i}
                    onClick={() => {
                      setDayIndex(i)
                      setSelected(null)
                    }}
                    className={`min-h-[44px] rounded-2xl px-3.5 text-left text-[13px] leading-tight transition-colors ${dayIndex === i ? 'bg-teal text-navy' : 'bg-panel text-ink-2 hover:text-ink'}`}
                  >
                    <span className="block font-display text-[14px] font-semibold">{i === 0 ? 'Today' : fmtWeekday(d.start + 43200, d.offset)}</span>
                    <span className="tabular opacity-80">{d.best.paddle ? rating(d.best.paddle.score).word : 'Poor'} paddle</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="card mt-4 p-4 sm:p-6">
              <BestTimes day={day} />
              <div className="mt-5">
                <Loom day={day} loc={loc} selected={sel} onSelect={setSelected} isToday={dayIndex === 0} />
              </div>
            </div>
          </section>

          <section aria-labelledby="cond-h">
            <h2 id="cond-h" className="text-[22px] font-bold">
              Conditions <span className="font-sans text-[15px] font-normal text-ink-3">at {fmtTime(row.t, day.offset, { short: true })}</span>
            </h2>
            <div className="mt-4">
              <Conditions day={day} row={row} />
            </div>
          </section>

          <section aria-labelledby="water-h">
            <h2 id="water-h" className="text-[22px] font-bold">Water nearby</h2>
            <p className="mt-1 text-[15px] text-ink-2">{day.cold.off ? `Launches near ${loc.name}, saved for the thaw. Expect ice at the ramps.` : freezingNow ? `Launches near ${loc.name}, for once it warms up.` : `Lakes and launches within about 12 miles of ${loc.name}.`}</p>
            <div className="mt-4">
              <WaterNearby loc={loc} water={water} status={waterStatus} onRetry={() => loadWater(loc)} off={day.cold.off || freezingNow} />
            </div>
          </section>

          <HowScoresWork />
        </main>
      )}

      <Footer weather={weather} onRefresh={() => loadWeather(loc)} refreshing={wStatus === 'loading'} />

      {showCold && (
        <Sheet label="Too cold to paddle" onClose={closeCold}>
          <div className="-mx-5 -mt-5 overflow-hidden rounded-t-[27px]">
            <FrozenScene />
          </div>
          <h2 className="mt-5 text-[28px] font-bold leading-[1.1]">Probably not worth it.</h2>
          <p className="mt-2 text-[16px] text-ink-2">{offReason(today.cold, nowRow.temperature_2m, loc.name)}</p>
          <button className="btn btn-primary mt-5 w-full" onClick={closeCold} autoFocus>Fair enough</button>
        </Sheet>
      )}

      {sheet && (
        <Sheet label="Change location" onClose={() => { setSheet(false); setPickErr(null) }}>
          <h2 className="text-[22px] font-bold">Change location</h2>
          <p className="mb-5 mt-1 text-[15px] text-ink-2">Now showing {loc.name}.</p>
          <LocationPicker onGps={useGps} onZip={useZip} busy={busy} error={pickErr} compact />
        </Sheet>
      )}
    </div>
  )
}

function ColdNote({ day, row, place }) {
  const { cold } = day
  let text = null
  if (cold.off || isFreezing(row)) text = offReason(cold, row.temperature_2m, place)
  else if (cold.cold) text = `The past week averaged ${Math.round(cold.weekMean)}°, so the water is likely dangerously cold. Dress for the water, not the air.`
  return text && <p className="mt-3 max-w-[52ch] text-[16px] text-ink-2">{text}</p>
}

function headline(day, freezingNow) {
  if (day.cold.off) return 'Probably not worth it.'
  if (freezingNow) return 'Probably not worth it right now.'
  const { paddle, bite } = day.best
  const o = day.offset
  const p = paddle && paddle.score >= 40 ? `Paddle ${fmtRange(paddle.from, paddle.to, o)}` : null
  const b = bite && bite.score >= 40 ? `fish bite best ${fmtRange(bite.from, bite.to, o)}` : null
  if (p && b) return `${p}, ${b}.`
  if (b) return `Rough day to paddle, but fish bite best ${fmtRange(bite.from, bite.to, o)}.`
  if (p) return `${p}. Slow fishing all day.`
  return 'A day to stay ashore and tie some flies.'
}

function BestTimes({ day }) {
  const o = day.offset
  const items = [
    ['Best paddling', day.best.paddle, 'text-teal-soft', <Paddle key="p" width={18} height={18} />],
    ['Best bite', day.best.bite, 'text-blue-soft', <Fish key="f" width={18} height={18} />],
  ]
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map(([label, b, cls, icon]) => (
        <div key={label} className="rounded-2xl bg-raised px-4 py-3">
          <p className={`flex items-center gap-1.5 text-[13px] font-semibold ${cls}`}>{icon}{label}</p>
          <p className="mt-1 font-display text-[19px] font-bold leading-tight tabular sm:text-[22px]">{b ? fmtRange(b.from, b.to, o) : 'Not today'}</p>
          {b && <p className="text-[13px] text-ink-3">Peaks at {b.score}, {rating(b.score).word.toLowerCase()}</p>}
        </div>
      ))}
    </div>
  )
}

function Welcome(props) {
  return (
    <div className="flex min-h-dvh flex-col">
      <div className="weave flex flex-1 flex-col pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
          <Mark size={56} />
          <h1 className="mt-6 text-[44px] font-bold leading-[1.02]">Paddle &amp; Cast</h1>
          <p className="mt-3 text-[17px] text-ink-2">
            Wind, weather and feeding times for the water near you, scored for kayaking and fishing, with directions to the nearest launch.
          </p>
          <div className="card mt-8 p-5">
            <LocationPicker {...props} />
          </div>
          <p className="mt-4 text-[13px] text-ink-3">Your location is saved only on this device, and sent only to the free weather, map and place-name services that power the app.</p>
        </div>
      </div>
      <div className="mx-auto w-full max-w-md px-5 py-6">
        <VeraWeaveCredit />
      </div>
    </div>
  )
}

function Sheet({ label, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', k)
      document.body.style.overflow = prev
    }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-[2000] flex items-end justify-center bg-[rgb(4_8_18/.7)] sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="rise relative w-full max-w-md rounded-t-[28px] border border-[var(--line-2)] bg-panel p-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <button className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full text-ink-2 hover:bg-raised" onClick={onClose} aria-label="Close">
          <Close />
        </button>
        {children}
      </div>
    </div>
  )
}

function HeroSkeleton() {
  return (
    <div aria-label="Loading conditions" aria-busy="true">
      <div className="skeleton h-4 w-40" />
      <div className="skeleton mt-3 h-9 w-[85%]" />
      <div className="skeleton mt-2 h-9 w-[60%]" />
      <div className="mt-8 grid grid-cols-2 gap-3">
        <div className="skeleton h-[230px] !rounded-[22px]" />
        <div className="skeleton h-[230px] !rounded-[22px]" />
      </div>
    </div>
  )
}

function ErrorBlock({ onRetry }) {
  return (
    <div className="card p-6">
      <h1 className="text-[24px] font-bold">The forecast didn't load</h1>
      <p className="mt-1 text-ink-2">{weatherCredit.name} didn't answer. Check your signal and try again.</p>
      <button className="btn btn-primary mt-4" onClick={onRetry}>Try again</button>
    </div>
  )
}

function HowScoresWork() {
  return (
    <section aria-labelledby="how-h" className="card p-5 sm:p-6">
      <h2 id="how-h" className="text-[20px] font-bold">How the scores work</h2>
      <div className="mt-3 grid gap-5 text-[15px] text-ink-2 sm:grid-cols-2">
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink"><Paddle width={18} height={18} className="text-teal" />Paddle Score</p>
          <p className="mt-1">Mostly wind. Under 6 mph is glassy, 10 to 15 mph is work, and above 20 mph scores near zero. Gusts, rain, cold, fog and darkness pull it down. Thunderstorms, a likely frozen lake or a day that stays below freezing cap it at single digits. We estimate water from the past week's air temperature, so check locally.</p>
        </div>
        <div>
          <p className="flex items-center gap-2 font-semibold text-ink"><Fish width={18} height={18} className="text-blue" />Bite Score</p>
          <p className="mt-1">Solunar feeding windows (moon overhead or underfoot for major, moonrise or moonset for minor), the hour around sunrise and sunset, gently falling pressure, cloud, a light chop, and the days near a new or full moon all add to it.</p>
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap gap-2 text-[13px]">
        {[['Great', '80–100', 'bg-great'], ['Good', '60–79', 'bg-good'], ['Fair', '40–59', 'bg-fair'], ['Poor', '0–39', 'bg-poor']].map(([w, r, c]) => (
          <li key={w} className="flex items-center gap-2 rounded-full bg-raised px-3 py-1.5">
            <span className={`h-2 w-2 rounded-full ${c}`} aria-hidden="true" />
            <span className="font-semibold text-ink">{w}</span>
            <span className="text-ink-3 tabular">{r}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-[13px] text-ink-3">Scores are a guide, not a safety call. Check the sky, wear a PFD, and tell someone your plan.</p>
    </section>
  )
}

function Footer({ weather, onRefresh, refreshing }) {
  return (
    <footer className="mt-6 border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <VeraWeaveCredit />
        <div className="text-[13px] text-ink-3 sm:text-right">
          {weather && (
            <button className="mb-2 inline-flex min-h-[44px] items-center gap-2 text-ink-2 hover:text-ink" onClick={onRefresh} disabled={refreshing}>
              <Refresh width={16} height={16} />
              {refreshing ? 'Updating…' : `Updated ${new Date(weather.fetchedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Refresh`}
            </button>
          )}
          <p>
            {weatherCredit.text} <a className="underline underline-offset-2 hover:text-ink" href={weatherCredit.url} target="_blank" rel="noopener">{weatherCredit.name}</a>. Lakes and launches ©{' '}
            <a className="underline underline-offset-2 hover:text-ink" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors. More public launches from the Bureau of Land Management and state agencies in Florida, Michigan, Minnesota, Tennessee, Texas, Virginia, Washington and Wisconsin.
          </p>
        </div>
      </div>
    </footer>
  )
}
