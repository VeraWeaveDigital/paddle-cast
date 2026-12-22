import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { weatherCredit } from './lib/weather/index.js'
import { findPlaces, getPosition, loadWaterNearby, reverseName } from './lib/api.js'
import { buildDay, currentRowIndex, STALE_AFTER } from './lib/model.js'
import { decide } from './lib/decision.js'
import { fmtAge, fmtDay, fmtSpan, fmtTime, fmtWeekday, wall } from './lib/time.js'
import { rating } from './lib/scores.js'
import { isFreezing } from './lib/cold.js'
import { DEFAULT_PLAN, load, MODEL_VERSION, save } from './lib/settings.js'
import { RADIUS_MILES } from './lib/launches.js'
import { distMiles } from './lib/geo.js'
import { useCompared, useNow, usePlaceData } from './usePlaceData.js'
import { Mark, VeraWeaveCredit } from './components/Brand.jsx'
import { LocationPicker } from './components/LocationPicker.jsx'
import { Reasons, RatingChip, ScorePanel } from './components/ScorePanel.jsx'
import { Loom } from './components/Loom.jsx'
import { Conditions } from './components/Conditions.jsx'
import { WaterNearby } from './components/WaterNearby.jsx'
import { SpotCard } from './components/SpotCard.jsx'
import { BestTimes, PlanSettings } from './components/Plan.jsx'
import { TabPanel, Tabs } from './components/Tabs.jsx'
import { Sheet } from './components/Sheet.jsx'
import { BestPlaces } from './components/BestPlaces.jsx'
import { ToneChip, TONES } from './components/Tone.jsx'
import { Scene, sceneFor } from './components/Scene.jsx'
import { TabBar } from './components/TabBar.jsx'
import { FrozenScene } from './components/FrozenScene.jsx'
import { Chevron, Map as MapIcon, Pin, Refresh, Paddle, Fish } from './components/icons.jsx'

const Journal = lazy(() => import('./components/Journal.jsx'))

const PICK_ERRORS = {
  denied: 'Location is turned off for this site. Allow it in your browser settings, or enter a zip code.',
  unavailable: "Your phone couldn't get a GPS fix. Try again outside, or enter a zip code.",
  unsupported: "This browser can't share location. Enter a zip code instead.",
  'zip-format': 'US zip codes have 5 digits, like 55401.',
}

// A link ending in ?zip=55401 opens on that place without changing the visitor's saved one.
const linkedZip = new URLSearchParams(window.location.search).get('zip')?.trim() || null
const savedPlace = () => {
  const l = load('location.v1', null)
  return Number.isFinite(l?.lat) && Number.isFinite(l?.lon) ? l : null
}

// Every visit starts from where the visitor is now. Their last GPS spot can show while we check;
// a place they looked up is only a fallback, so it never passes for where they are.
const lastPlace = savedPlace()
const MOVED_MILES = 1
const LOC_NOTES = {
  checking: 'Checking where you are now…',
  here: 'Your current location',
  fallback: "We couldn't get your location. Showing your last place.",
}

export default function App() {
  const now = useNow()
  const [loc, setLoc] = useState(() => (!linkedZip && lastPlace?.source === 'gps' ? lastPlace : null))
  const [locNote, setLocNote] = useState(() => (loc ? 'checking' : null))
  const [spot, setSpot] = useState(null)
  const [radius, setRadius] = useState(RADIUS_MILES)
  const [nearby, setNearby] = useState(null)
  const [dayIndex, setDayIndex] = useState(0)
  const [selectedAt, setSelectedAt] = useState(null)
  const [plan, setPlan] = useState(() => ({ ...DEFAULT_PLAN, ...load('plan.v1', {}) }))
  const [busy, setBusy] = useState(null)
  const [pickError, setPickError] = useState(null)
  const [choices, setChoices] = useState(null)
  const [open, setOpen] = useState(null) // 'place' | 'trips'
  const [coldClosed, setColdClosed] = useState(() => load('coldseen.v1', null))

  const place = spot ?? loc
  const { weather, alerts, water, status, reload } = usePlaceData(place, !!spot, now)

  // Each search gets a number, so a slow answer can't replace a newer one.
  const search = useRef(0)
  const goTo = useCallback((l, { remember = true } = {}) => {
    if (remember) save('location.v1', l)
    setLoc(l)
    setLocNote(l.source === 'gps' ? 'here' : null)
    setSpot(null)
    setRadius(RADIUS_MILES)
    setNearby(null)
    setDayIndex(0)
    setSelectedAt(null)
    setOpen(null)
    setPickError(null)
    setChoices(null)
  }, [])
  const pick = useCallback(async (kind, work) => {
    const mine = ++search.current
    setBusy(kind)
    setPickError(null)
    setChoices(null)
    try {
      await work(() => mine === search.current)
    } catch (e) {
      if (mine === search.current) setPickError(PICK_ERRORS[e.message] ?? (e.message === 'not-found' ? "We couldn't find that place. Check the spelling or zip code and try again." : "The place lookup didn't answer. Check your connection and try again."))
    } finally {
      if (mine === search.current) setBusy(null)
    }
  }, [])
  const useGps = () =>
    pick('gps', async (current) => {
      const p = await getPosition()
      const name = (await reverseName(p.lat, p.lon)) || 'Your location'
      if (current()) goTo({ ...p, name, source: 'gps' })
    })
  const searchFor = useCallback(
    (text, opts) =>
      pick('zip', async (current) => {
        const found = await findPlaces(text)
        if (!current()) return
        if (found.length > 1) setChoices(found)
        else goTo({ ...found[0], source: 'zip' }, opts)
      }),
    [pick, goTo],
  )
  // Asking for the position is what makes the browser show its permission question.
  const locateOnOpen = useCallback(
    () =>
      pick('gps', async (current) => {
        try {
          const p = await getPosition()
          if (!current()) return
          if (lastPlace?.source === 'gps' && distMiles(p.lat, p.lon, lastPlace.lat, lastPlace.lon) < MOVED_MILES) {
            setLoc((l) => l ?? lastPlace)
            return setLocNote('here')
          }
          const name = (await reverseName(p.lat, p.lon)) || 'Your location'
          if (current()) goTo({ ...p, name, source: 'gps' })
        } catch (e) {
          if (!lastPlace) throw e
          if (!current()) return
          setLoc(lastPlace)
          setLocNote('fallback')
        }
      }),
    [pick, goTo],
  )
  useEffect(() => {
    if (linkedZip) searchFor(linkedZip, { remember: false })
    else locateOnOpen()
  }, [searchFor, locateOnOpen])
  // Once someone starts doing something else, a late position must not move the page under them.
  const stopLocating = () => {
    search.current++
    setBusy(null)
    setLocNote((n) => (n === 'checking' ? null : n))
  }
  const openSheet = (name) => {
    stopLocating()
    setOpen(name)
  }

  const [nearbyTry, setNearbyTry] = useState(0)
  useEffect(() => {
    if (!loc) return
    let live = true
    loadWaterNearby(loc.lat, loc.lon, (w) => live && setNearby(w), radius)
    return () => {
      live = false
    }
  }, [loc, radius, nearbyTry])

  const days = useMemo(
    () => (weather && place ? [0, 1, 2].map((i) => buildDay(weather, place, i, { ...plan, alerts, water, now })) : null),
    [weather, place, plan, alerts, water, now],
  )

  // Compare launches on the first day with a usable window. With none, there is nothing to send anyone to.
  const planDay = days?.find((d) => d.best.paddle)
  const compared = useCompared(nearby?.launches, alerts, !spot && !!planDay)

  const picker = { onGps: useGps, onSearch: searchFor, onChoose: (c) => goTo({ ...c, source: 'zip' }), choices, busy, error: pickError }
  if (!loc) return <Welcome {...picker} last={linkedZip ? null : lastPlace} onLast={() => { stopLocating(); goTo(lastPlace) }} />

  const today = days?.[0]
  const nowRow = today?.rows[currentRowIndex(today, now)]
  const decision = today && decide(days, today, nowRow, true, { area: !spot })

  const day = days?.[dayIndex]
  const nowIdx = dayIndex === 0 && day ? currentRowIndex(day, now) : -1
  const startIdx = !day ? -1 : nowIdx >= 0 ? nowIdx : Math.max(0, day.rows.findIndex((r) => r.t >= (day.best.paddle?.from ?? day.start + 43200) - 1800))
  const pickedIdx = day?.rows.findIndex((r) => r.t === selectedAt) ?? -1
  const sel = pickedIdx >= 0 ? pickedIdx : startIdx
  const row = day?.rows[sel]

  // The frozen pop-up shows once per place per day. The headline carries the warning the whole time.
  const frozen = today && (today.cold.kind === 'ice' || today.cold.frozenDay || isFreezing(nowRow))
  const coldId = today && `${loc.lat.toFixed(2)},${loc.lon.toFixed(2)}@${today.start}`
  const closeCold = () => {
    save('coldseen.v1', coldId)
    setColdClosed(coldId)
  }

  const chooseSpot = (p) => {
    stopLocating()
    setSpot(p)
    setSelectedAt(null)
    setDayIndex(0)
    document.getElementById('decision')?.focus()
    window.scrollTo({ top: 0 })
  }
  const draft = () => {
    const w = wall(now, weather?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone)
    return {
      id: crypto.randomUUID?.() ?? `trip-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      date: `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`,
      place: place.name,
      lat: place.lat,
      lon: place.lon,
      outcome: 'went',
      hours: null,
      species: '',
      catches: null,
      conditions: '',
      difficulty: '',
      match: '',
      notes: '',
      forecast: nowRow ? { paddle: nowRow.paddle.score, bite: nowRow.bite.score, verdict: decision.title, wind: nowRow.wind_speed_10m, gusts: nowRow.wind_gusts_10m, air: nowRow.temperature_2m, model: MODEL_VERSION, at: Math.round(now) } : null,
      photos: [],
    }
  }
  const updatePlan = (p) => {
    save('plan.v1', p)
    setPlan(p)
  }
  const stale = weather && now - weather.fetchedAt / 1000 > STALE_AFTER

  return (
    <div className="page min-h-dvh">
      <a href="#decision" className="skip">Skip to conditions</a>
      <p className="sr-only" role="status">{decision && status !== 'loading' ? `${place.name}. ${TONES[decision.tone].word}. ${decision.title}` : ''}</p>
      <header>
        <div className="relative">
        <Scene kind={today ? sceneFor({ tone: decision.tone, frozen: !!frozen, now, sun: today.sun }) : 'night'} paddling={decision?.tone === 'go'} />
        <div className="relative mx-auto max-w-5xl px-4 pb-[100px] pt-[calc(.75rem+env(safe-area-inset-top))] sm:px-6 sm:pb-[124px]">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5">
            <div className="flex items-center gap-2.5">
              <Mark size={38} />
              <span className="font-display text-[1.25rem] font-bold leading-tight tracking-tight">Paddle &amp; Cast</span>
            </div>
            <button type="button" className="btn btn-glass trips-top shrink-0 sm:order-1" onClick={() => openSheet('trips')}>My Trips</button>
          <button type="button" className="btn btn-glass w-full flex-wrap !justify-start !gap-y-0 !rounded-2xl !px-3.5 text-left sm:!max-w-[26rem]" onClick={() => openSheet('place')}>
            <Pin width={18} height={18} className="shrink-0 text-teal-soft" />
            <span className="flex-1 basis-[min(10rem,70%)] py-2 leading-tight [overflow-wrap:anywhere]">
              {loc.name}
              {locNote && <span className="mt-1 block font-sans text-[0.9375rem] font-normal leading-snug text-ink">{LOC_NOTES[locNote]}</span>}
            </span>
            <span className="ml-auto flex shrink-0 items-center gap-0.5 py-1 text-teal-soft">Change<Chevron width={16} height={16} /></span>
          </button>
          </div>
        </div>
        </div>

        <div className="mx-auto max-w-5xl px-4 pb-2 pt-1 sm:px-6">
          {!today ? (
            status === 'error' ? <ErrorBlock onRetry={reload} /> : <HeroSkeleton />
          ) : (
            <div id="decision" tabIndex={-1} className="outline-none">
              {spot && <p className="font-display text-[1.0625rem] font-semibold [overflow-wrap:anywhere]">{spot.name}</p>}
              <p className="text-[0.9375rem] text-ink-2">
                {fmtDay(now, today.tz)}, {fmtTime(now, today.tz)}. Forecast {fmtAge(now - weather.fetchedAt / 1000)}.
              </p>
              {status === 'error' && (
                <p role="alert" className="mt-2 rounded-xl border border-fair/50 px-3.5 py-2 text-[0.9375rem]">
                  {weatherCredit.name} didn't answer, so this is the last forecast we got. <button type="button" className="min-h-[44px] font-semibold text-teal-soft underline underline-offset-2" onClick={reload}>Try again</button>
                </p>
              )}
              {stale && status === 'loading' && <p role="status" className="mt-2 text-[0.9375rem] text-ink-2">Getting a fresh forecast.</p>}
              <Verdict decision={decision} sun={today.sun} now={now} />
              {!spot && planDay && <BestPlaces weather={weather} day={planDay} compared={compared} looking={!nearby || nearby.community === 'loading'} plan={plan} now={now} onSpot={chooseSpot} />}
              {!spot && <a className="btn btn-quiet mt-4 w-full sm:w-auto" href="#water-h"><MapIcon width={18} height={18} />See the map and all launches</a>}
              {nowRow && (
                <div className={`mt-6 grid grid-cols-1 gap-3 ${nowRow.paddle.score == null ? 'sm:grid-cols-2' : 'min-[21em]:grid-cols-2'}`}>
                  <ScorePanel label="Paddle" icon={<Paddle width={18} height={18} />} color="#00B8D4" of={nowRow.paddle} />
                  <ScorePanel label="Bite" icon={<Fish width={18} height={18} />} color="#7EA9FF" of={nowRow.bite} note={nowRow.bite.score != null && 'A rough guess, not your odds.'} />
                </div>
              )}
              {spot && <SpotCard spot={spot} status={water ? 'ready' : 'loading'} body={water} now={now} backTo={loc.name} onBack={() => { setSpot(null); setSelectedAt(null) }} />}
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-12 px-4 py-10 sm:px-6">
        {day && row && (
          <>
            <section aria-labelledby="day-h">
              <h2 id="day-h" tabIndex={-1} className="scroll-mt-5 text-[1.5rem] font-bold outline-none">Plan a trip</h2>
              <PlanSettings plan={plan} onChange={updatePlan} />
              <Tabs
                id="day"
                label="Day"
                className="mt-3 grid grid-cols-3 gap-1 rounded-[20px] border border-[var(--line)] bg-panel p-1"
                tabClass={(on) => `min-h-[54px] rounded-2xl px-1 py-1.5 text-center leading-tight transition-colors ${on ? 'bg-teal text-navy' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}
                tabs={days.map((d) => ({
                  id: d.index,
                  content: (
                    <>
                      <span className="block font-display text-[1rem] font-semibold">{d.index === 0 ? 'Today' : fmtWeekday(d.start + 43200, d.tz)}</span>
                      <span className="block text-[0.9375rem]">{d.best.paddle ? rating(d.best.paddle.low).word : d.index === 0 && d.hadWindow ? 'Ended' : 'No window'}</span>
                    </>
                  ),
                }))}
                value={dayIndex}
                onChange={(i) => {
                  setDayIndex(i)
                  setSelectedAt(null)
                }}
              />
              <TabPanel id="day" value={dayIndex} className="card mt-4 p-4 sm:p-6">
                <BestTimes day={day} />
                <div className="mt-6">
                  <Loom day={day} selected={sel} onSelect={(i) => setSelectedAt(day.rows[i].t)} now={now} />
                </div>
                <HourDetail day={day} row={row} index={sel} isNow={nowIdx === sel} onSelect={(i) => setSelectedAt(day.rows[i].t)} onNow={nowIdx >= 0 ? () => setSelectedAt(null) : null} />
              </TabPanel>
            </section>

            <section aria-labelledby="cond-h">
              <h2 id="cond-h" className="flex flex-wrap items-baseline justify-between gap-x-3 text-[1.5rem] font-bold">
                Conditions <span className="font-sans text-[1rem] font-normal tracking-normal text-ink-2">{fmtWeekday(row.t, day.tz)} at {fmtTime(row.t, day.tz, { short: true })}</span>
              </h2>
              <div className="mt-4"><Conditions day={day} row={row} /></div>
            </section>
          </>
        )}

        <section aria-labelledby="water-h">
          <h2 id="water-h" tabIndex={-1} className="scroll-mt-5 text-[1.5rem] font-bold outline-none">Water nearby</h2>
          <p className="mt-1 text-[1rem] text-ink-2">
            {frozen ? `Launches near ${loc.name}, for once it warms up.` : `Lakes and launches within about ${Math.floor(radius)} miles of ${loc.name}.`}
          </p>
          <div className="mt-4">
            <WaterNearby key={`${loc.lat},${loc.lon}`} loc={loc} water={nearby} radius={radius} onRadius={(r) => { setNearby(null); setRadius(r) }} onRetry={() => { setNearby(null); setNearbyTry((n) => n + 1) }} spot={spot} onSpot={chooseSpot} now={now} off={!!frozen} />
          </div>
        </section>

        <HowScoresWork />
      </main>

      <Footer weather={weather} tz={weather?.tz} onRefresh={reload} refreshing={status === 'loading'} sources={nearby?.sources ?? []} />

      <TabBar onTrips={() => openSheet('trips')} />

      {frozen && !open && coldClosed !== coldId && (
        <Sheet label="Too cold to paddle" onClose={closeCold}>
          <div className="-mx-5 -mt-5 overflow-hidden"><FrozenScene /></div>
          <h2 className="mt-5 text-[1.75rem] font-bold leading-[1.1]">Probably not worth it.</h2>
          <p className="mt-2 text-[1rem] font-semibold">Avoid launching. Ice and dangerously cold water are possible.</p>
          <p className="mt-1 text-[1rem] text-ink-2">{isFreezing(nowRow) ? `It's ${Math.round(nowRow.temperature_2m)}° near ${loc.name} right now.` : today.cold.frozenDay ? `It won't get above freezing near ${loc.name} today.` : `The air near ${loc.name} has averaged ${Math.round(today.cold.basis)}° lately.`} Water conditions are unverified.</p>
          <button type="button" className="btn btn-primary mt-5 w-full" onClick={closeCold}>Fair enough</button>
        </Sheet>
      )}

      {open === 'place' && (
        <Sheet label="Change location" onClose={() => { search.current++; setBusy(null); setOpen(null); setPickError(null); setChoices(null) }}>
          <h2 className="pr-12 text-[1.375rem] font-bold">Change location</h2>
          <p className="mb-5 mt-1 text-[1rem] text-ink-2">Now showing {loc.name}.</p>
          <LocationPicker {...picker} compact />
        </Sheet>
      )}

      {open === 'trips' && (
        <Sheet label="My Trips" onClose={() => setOpen(null)} wide>
          <Suspense fallback={<p role="status">Opening your trips.</p>}>
            <Journal draft={draft} comfort={plan.comfort} onComfort={(comfort) => updatePlan({ ...plan, comfort })} />
          </Suspense>
        </Sheet>
      )}
    </div>
  )
}

function Verdict({ decision: d, sun, now }) {
  const light = sun.dawn && sun.dusk && (now < sun.dawn ? `${fmtSpan(sun.dawn - now)} until first light` : now < sun.dusk ? `${fmtSpan(sun.dusk - now)} until last light` : null)
  return (
    <div className="mt-2.5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ToneChip tone={d.tone} big />
        {light && <p className="text-[1rem] font-semibold tabular">{light}</p>}
      </div>
      <h1 className="mt-3 max-w-[22ch] text-[2rem] font-bold leading-[1.1] sm:text-[2.625rem]">{d.title}</h1>
      {d.reason && <p className="mt-2 max-w-[56ch] text-[1.0625rem]">{d.reason}</p>}
      {d.next && <p className="mt-2 max-w-[56ch] text-[1rem] text-ink-2 tabular">{d.next}</p>}
    </div>
  )
}

function HourDetail({ day, row, index, isNow, onSelect, onNow }) {
  const arrow = (dir) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={dir < 0 ? 'm15 5-7 7 7 7' : 'm9 5 7 7-7 7'} /></svg>
  const step = 'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--line-2)] disabled:opacity-40'
  return (
    <div className="mt-5 rounded-2xl bg-raised p-4">
      <div className="flex items-center justify-between gap-2">
        <button type="button" className={step} aria-label="Hour before" disabled={index === 0} onClick={() => onSelect(index - 1)}>{arrow(-1)}</button>
        <h3 className="text-center text-[1.125rem] font-bold">{fmtTime(row.t, day.tz, { short: true })}{isNow && ', now'}</h3>
        <button type="button" className={step} aria-label="Hour after" disabled={index === day.rows.length - 1} onClick={() => onSelect(index + 1)}>{arrow(1)}</button>
      </div>
      <dl className="mt-3 flex flex-wrap justify-center gap-x-6 gap-y-2 text-[1rem]">
        {[['Paddle', row.paddle], ['Bite', row.bite]].map(([k, s]) => (
          <div key={k} className="flex flex-wrap items-center justify-center gap-2"><dt className="font-semibold">{k}</dt><dd className="flex flex-wrap items-center gap-2 tabular">{s.score}<RatingChip of={s} /></dd></div>
        ))}
      </dl>
      {row.paddle.reasons.length > 0 && (
        <details className="mt-2">
          <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.9375rem] font-semibold text-teal-soft">Why this Paddle Score</summary>
          <Reasons list={row.paddle.reasons} />
        </details>
      )}
      {!isNow && onNow && <button type="button" className="min-h-[44px] text-[0.9375rem] font-semibold text-teal-soft underline underline-offset-2" onClick={onNow}>Back to now</button>}
    </div>
  )
}

function Welcome({ last, onLast, ...props }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="relative flex flex-1 flex-col">
        <div className="relative">
          <Scene kind="gold" paddling />
          <div className="relative mx-auto h-[calc(268px+env(safe-area-inset-top))] max-w-md px-5 pt-[calc(1.25rem+env(safe-area-inset-top))]"><Mark size={52} /></div>
        </div>
        <div className="mx-auto w-full max-w-md px-5 pb-10">
          <h1 className="mt-3 text-[2.5rem] font-bold leading-[1.02]">Paddle &amp; Cast</h1>
          <p className="mt-3 text-[1.0625rem] text-ink-2">
            Know when to go and where to launch. Wind, weather and warnings for kayaking and kayak fishing near you.
          </p>
          <div className="card mt-6 p-5">
            {props.busy === 'gps' && <p role="status" className="mb-4 text-[1rem]">Finding where you are. If your browser asks, choose Allow to see conditions around you.</p>}
            <LocationPicker {...props} />
            {last && <button type="button" className="btn btn-quiet mt-4 w-full" onClick={onLast}>Show {last.name} instead</button>}
          </div>
          <p className="mt-4 text-[0.9375rem] text-ink-2">Your location is saved only on this device. It is sent to the weather, water, map and place-name services that power the app, and nowhere else.</p>
        </div>
      </main>
      <footer className="mx-auto w-full max-w-md px-5 py-6">
        <VeraWeaveCredit />
      </footer>
    </div>
  )
}

function HeroSkeleton() {
  return (
    <div role="status" aria-label="Loading conditions" aria-busy="true">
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
      <h1 className="text-[1.5rem] font-bold">The forecast didn't load</h1>
      <p className="mt-1 text-ink-2">{weatherCredit.name} didn't answer. Check your signal and try again.</p>
      <button className="btn btn-primary mt-4" onClick={onRetry}>Try again</button>
    </div>
  )
}

function HowScoresWork() {
  return (
    <section aria-labelledby="how-h" className="card p-5 sm:p-6">
      <details>
      <summary className="flex min-h-[44px] cursor-pointer items-center justify-between">
      <h2 id="how-h" className="text-[1.25rem] font-bold">How the scores work</h2></summary>
      <div className="mt-3 grid gap-5 text-[1rem] text-ink-2 sm:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><Paddle width={18} height={18} className="text-teal" />Paddle Score</h3>
          <p className="mt-1">Mostly wind and gusts, then rain, fog and how the air feels. Warnings come first. Likely cold water, freezing air, thunderstorms, dense fog, gusts of 30 mph, darkness and serious official alerts remove the score completely.</p>
          <p className="mt-2">We estimate cold water from recent air temperatures, because most lakes have no public readings. The estimate can warn you. It can't tell you the water is warm, or that ice is safe.</p>
        </div>
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-ink"><Fish width={18} height={18} className="text-blue-soft" />Bite Score</h3>
          <p className="mt-1">An experimental guess at fishing from a kayak. An 80 doesn't mean an 80% chance of a catch. Time near sunrise and sunset counts most, then moon times, cloud, light chop and falling pressure. These are anglers' rules of thumb that nobody has proven for every fish.</p>
        </div>
      </div>
      <ul className="mt-5 flex flex-wrap gap-2 text-[0.9375rem]">
        {[['Great', '80–100', 'bg-great'], ['Good', '60–79', 'bg-good'], ['Fair', '40–59', 'bg-fair'], ['Poor', '0–39', 'bg-poor']].map(([w, r, c]) => (
          <li key={w} className="flex items-center gap-2 rounded-full bg-raised px-3 py-1.5">
            <span className={`h-2 w-2 rounded-full ${c}`} aria-hidden="true" />
            <span className="font-semibold text-ink">{w}</span>
            <span className="text-ink-2 tabular">{r}</span>
          </li>
        ))}
      </ul>
      </details>
      <p className="mt-2 text-[1rem]">Scores can't tell you a trip is safe. Look at the water and sky, wear a life jacket, and tell someone your plan.</p>
    </section>
  )
}

function Footer({ weather, tz, onRefresh, refreshing, sources }) {
  const link = 'underline underline-offset-2 hover:text-ink'
  return (
    <footer className="mt-6 border-t border-[var(--line)]">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <VeraWeaveCredit />
        <div className="text-[0.9375rem] text-ink-2 sm:max-w-[60ch]">
          {weather && (
            <button type="button" className="mb-2 inline-flex min-h-[44px] items-center gap-2 hover:text-ink" onClick={onRefresh} disabled={refreshing}>
              <Refresh width={16} height={16} />
              {refreshing ? 'Updating…' : `Updated ${fmtTime(weather.fetchedAt / 1000, tz)}. Refresh`}
            </button>
          )}
          <p>
            {weatherCredit.text} <a className={link} href={weatherCredit.url} target="_blank" rel="noopener">{weatherCredit.name}</a>. Alerts and waves from the <a className={link} href="https://www.weather.gov/" target="_blank" rel="noopener">National Weather Service</a>. Water readings from the <a className={link} href="https://waterdata.usgs.gov/" target="_blank" rel="noopener">US Geological Survey</a>. Map, lakes and launches ©{' '}
            <a className={link} href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors{sources.length > 0 && <>, with launches from {sources.map((s, i) => <span key={s.id}>{i > 0 && ', '}<a className={link} href={s.page} target="_blank" rel="noopener">{s.name}</a></span>)}</>}.
          </p>
        </div>
      </div>
    </footer>
  )
}
