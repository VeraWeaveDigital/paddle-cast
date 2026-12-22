import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import { appleMapsUrl, googleMapsUrl } from '../lib/geo.js'
import { launchOn } from '../lib/launches.js'
import { fmtAge } from '../lib/time.js'
import { TabPanel, Tabs } from './Tabs.jsx'
import { Directions, Paddle, Ramp, Waves } from './icons.jsx'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const launchSvg =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0B1426" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 17 17 7"/><ellipse cx="18.6" cy="5.4" rx="1.9" ry="3.4" transform="rotate(45 18.6 5.4)" fill="#0B1426"/><ellipse cx="5.4" cy="18.6" rx="1.9" ry="3.4" transform="rotate(45 5.4 18.6)" fill="#0B1426"/></svg>'
export const miles = (m) => (m < 0.1 ? '< 0.1 mi' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi`)

const HINTS = { closed: 'Listed as closed', restricted: 'Restricted', unverified: 'Unverified access' }

/** What to know before driving there, in one line. */
export function subline(p) {
  if (!p.access) return p.type
  return [p.facility === 'ramp' ? 'Boat ramp' : 'Carry-in', p.water && !p.name.toLowerCase().includes(p.water.toLowerCase()) && p.water, p.fee && 'Fee', HINTS[p.access]].filter(Boolean).join(' · ')
}

const twoFingers = () => window.matchMedia('(pointer: coarse)').matches

function MapView({ loc, items, activeId, onPick, off }) {
  const [tilesFailed, setTilesFailed] = useState(false)
  const box = useRef(null)
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })
  const map = useRef(null)
  const layer = useRef(null)
  const markers = useRef(new Map())

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false, dragging: !twoFingers() })
    // OpenStreetMap's standard tiles, recolored to night tones in CSS so the map sits in the navy UI.
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'night-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m)
    tiles.on('tileerror', () => setTilesFailed(true))
    tiles.on('tileload', () => setTilesFailed(false))
    m.attributionControl.setPrefix(false)
    L.control.zoom({ position: 'bottomleft' }).addTo(m)
    map.current = m
    layer.current = L.layerGroup().addTo(m)
    return () => {
      m.remove()
      map.current = null
    }
  }, [])

  useEffect(() => {
    const m = map.current
    if (!m) return
    layer.current.clearLayers()
    markers.current.clear()
    L.marker([loc.lat, loc.lon], {
      icon: L.divIcon({ className: 'pin-you', html: '<i class="pulse-ring"></i><b></b>', iconSize: [18, 18] }),
      keyboard: false,
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(layer.current)

    for (const p of items) {
      const icon =
        p.access
          ? L.divIcon({ className: `pin-launch ${off || p.access !== 'public' ? 'is-off' : ''}`, html: `<span>${launchSvg}</span>`, iconSize: [30, 30], iconAnchor: [15, 34], popupAnchor: [0, -30] })
          : L.divIcon({ className: 'pin-water', html: '<span></span>', iconSize: [14, 14], popupAnchor: [0, -8] })
      const mk = L.marker([p.lat, p.lon], { icon, title: p.name, keyboard: false, riseOnHover: true })
      const to = p.access ? p : p.launch
      const link = (url, name) => `<a class="pop-dir" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Directions to ${esc(to.name)} in ${name}">${name}</a>`
      mk.bindPopup(
        `<strong>${esc(p.name)}</strong><br><span class="pop-sub">${esc(subline(p))} · ${esc(miles(p.mi))}</span>` +
          (to ? `<span class="pop-sub">${p.access ? 'Directions' : `Directions to ${esc(to.name)}`}</span><span class="pop-row">${link(googleMapsUrl(to.lat, to.lon), 'Google Maps')}${link(appleMapsUrl(to.lat, to.lon), 'Apple Maps')}</span>` : '<span class="pop-sub">No launch listed on this water.</span>'),
        { minWidth: 236, autoPan: false },
      )
      mk.on('click', () => pick.current(p.id))
      mk.addTo(layer.current)
      markers.current.set(p.id, mk)
    }

    const near = items.slice(0, 8).map((p) => [p.lat, p.lon])
    const b = L.latLngBounds([[loc.lat, loc.lon], ...near])
    m.fitBounds(b.pad(0.15), { maxZoom: 13, animate: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, loc.lat, loc.lon, off])

  useEffect(() => {
    markers.current.forEach((mk, id) => {
      const el = mk.getElement()
      el?.classList.toggle('is-active', id === activeId)
    })
    const mk = markers.current.get(activeId)
    if (mk && map.current) {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const m = map.current
      const zoom = Math.max(m.getZoom(), 13)
      // Sit the pin below the middle so its whole pop-up fits above it.
      const center = m.unproject(m.project(mk.getLatLng(), zoom).subtract([0, 75]), zoom)
      m.flyTo(center, zoom, { animate: !reduce, duration: 0.6 })
      mk.openPopup()
    }
  }, [activeId])

  return (
    <div className="relative">
      {twoFingers() && <p className="px-2.5 pb-2 pt-1 text-[0.9375rem] text-ink-2">Tap a pin for directions. Use two fingers to move the map.</p>}
      <div ref={box} className="h-[300px] w-full sm:h-[380px]" role="region" aria-label="Map. Everything on it is also in the list below." />
      {tilesFailed && (
        <p role="status" className="absolute inset-x-3 bottom-8 z-[1000] rounded-xl bg-navy/90 px-3 py-2 text-[0.9375rem]">The map background didn't load. The list below still works.</p>
      )}
    </div>
  )
}


const ACCESS = [
  ['public', 'Listed as public', (p) => p.access === 'public'],
  ['unverified', 'Unverified', (p) => p.access === 'unverified'],
  ['restricted', 'Restricted or closed', (p) => p.access === 'restricted' || p.access === 'closed'],
]

export function MapChoice({ p }) {
  const cls = 'btn btn-tint flex-1 basis-[9.5rem] whitespace-nowrap !px-3'
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={`Directions to ${p.name}`}>
      <a className={cls} href={googleMapsUrl(p.lat, p.lon)} target="_blank" rel="noopener" aria-label={`Directions to ${p.name} in Google Maps`}><Directions width={16} height={16} />Google Maps</a>
      <a className={cls} href={appleMapsUrl(p.lat, p.lon)} target="_blank" rel="noopener" aria-label={`Directions to ${p.name} in Apple Maps`}><Directions width={16} height={16} />Apple Maps</a>
    </div>
  )
}

function Details({ p, isSpot, onSpot }) {
  const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <div className="space-y-3 px-4 pb-4 text-[0.9375rem] text-ink-2">
      {p.access && (
        <ul className="list-disc space-y-1 pl-5 marker:text-fair">
          {p.access === 'public' && <li>The source lists this as public. Nobody has checked it for this app.</li>}
          {p.access === 'unverified' && !p.questionable && <li>The map doesn't say whether the public can launch here.</li>}
          {p.fee === true && <li>Fee required.</li>}
          {p.notes.map((n) => <li key={n}>{n}</li>)}
        </ul>
      )}
      <button type="button" className="btn btn-primary w-full" onClick={() => onSpot(p)} disabled={isSpot}>{isSpot ? 'Showing conditions here' : 'Check conditions here'}</button>
      {p.access ? (
        <MapChoice p={p} />
      ) : p.launch ? (
        <div><p className="mb-2">Directions to {p.launch.name}, the closest launch listed on this water.{p.launch.access !== 'public' && ' Access there is unverified.'}</p><MapChoice p={p.launch} /></div>
      ) : (
        <p>No launch is listed on this water, so there's nowhere we can send you for directions.</p>
      )}
      {p.source && (
        <p className="text-[0.875rem]">
          Source: {p.source.url ? <a className="underline underline-offset-2" href={p.source.url} target="_blank" rel="noopener">{p.source.name}</a> : p.source.name}, downloaded {day(p.source.imported)}.
          {p.alsoIn?.length > 0 && ` Also in ${p.alsoIn.join(', ')}.`}
          {p.original && ` Listed there as "${p.original}".`}
          {p.correction && <> {p.correction.why} <a className="underline underline-offset-2" href={p.correction.evidence} target="_blank" rel="noopener">See evidence</a>, checked {day(`${p.correction.checked}T12:00`)}.</>}
        </p>
      )}
    </div>
  )
}

/** Which lists answered. A list that failed is named here so a short list never looks complete. */
function Coverage({ water, now, onRetry }) {
  const failed = [...water.sources.filter((s) => !s.ok).map((s) => s.name), ...(water.community === 'failed' ? ['the OpenStreetMap community map'] : [])]
  const agencies = water.sources.some((s) => s.ok)
  return (
    <div className="mt-3 space-y-2 text-[0.9375rem] text-ink-2">
      <p>{agencies ? 'Includes state and community records. Launches may be missing. Access, fees and seasonal closures may change.' : 'Launches may be missing. These locations come from community maps and available public records. Confirm access before traveling.'}</p>
      {failed.length > 0 && (
        <p role="status" className="rounded-xl border border-fair/50 px-3.5 py-2.5 text-ink">
          We couldn't reach {failed.join(' or ')}, so this list is incomplete.{' '}
          <button type="button" className="min-h-[44px] font-semibold text-teal-soft underline underline-offset-2" onClick={onRetry}>Try again</button>
        </p>
      )}
      {water.community === 'loading' && <p role="status">Still adding the community map. That can take up to a minute.</p>}
      {water.savedAt && now * 1000 - water.savedAt > 86400000 && <p>Saved on this device {fmtAge(now - water.savedAt / 1000)}.</p>}
    </div>
  )
}

export function WaterNearby({ loc, water, radius, onRadius, onRetry, spot, onSpot, now, off = false }) {
  const [tab, setTab] = useState('launch')
  const [access, setAccess] = useState(null)
  const [facility, setFacility] = useState('all')
  const [active, setActive] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const launches = useMemo(() => water?.launches ?? [], [water])
  const lakes = useMemo(() => (water?.lakes ?? []).map((w) => ({ ...w, launch: launchOn(w, launches) })), [water, launches])
  // Most states have no official list, so without any public listings start with what there is and say so.
  const shownAccess = access ?? ACCESS.find(([, , is]) => launches.some(is))?.[0] ?? 'public'
  const isShown = ACCESS.find(([k]) => k === shownAccess)[2]
  const list = useMemo(() => (tab === 'launch' ? launches.filter((p) => isShown(p) && (facility === 'all' || p.facility === facility)) : lakes), [tab, launches, lakes, isShown, facility])
  const shown = showAll ? list : list.slice(0, 12)
  const loading = !water || (water.community === 'loading' && !launches.length)

  const pickOnMap = (id) => {
    setActive(id)
    if (list.findIndex((p) => p.id === id) >= 12) setShowAll(true)
  }

  if (loading) {
    return (
      <div className="card p-1.5">
        <div className="skeleton grid h-[300px] place-items-center p-6 text-center" role="status">
          <p className="max-w-[30ch] text-[0.9375rem] text-ink-2">Searching for lakes and launches. The first look at a new spot can take up to a minute.</p>
        </div>
      </div>
    )
  }

  const nothingFailed = water.community !== 'failed' && water.sources.every((s) => s.ok)
  const agency = water.sources.find((s) => s.state)
  return (
    <div>
      <div className="card overflow-hidden p-1.5">
        <MapView loc={loc} items={list} activeId={active} onPick={pickOnMap} off={off} />
      </div>

      <Tabs
        id="water"
        label="Show"
        className="mt-4 grid grid-cols-2 gap-1 rounded-[20px] border border-[var(--line)] bg-panel p-1"
        tabClass={(on) => `min-h-[46px] rounded-2xl px-2 font-display transition-colors text-[0.9375rem] font-semibold leading-tight ${on ? 'bg-teal text-navy' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}
        tabs={[
          { id: 'launch', content: `Launches ${launches.length}` },
          { id: 'water', content: `Lakes and ponds ${lakes.length}` },
        ]}
        value={tab}
        onChange={(t) => {
          setTab(t)
          setShowAll(false)
          setActive(null)
        }}
      />

      <TabPanel id="water" value={tab}>
        <Coverage water={water} now={now} onRetry={onRetry} />
        {tab === 'launch' && launches.length > 0 && (
          <div className="mt-4 grid gap-3 min-[30em]:grid-cols-2">
            <label className="text-[0.9375rem] font-semibold">
              Access
              <select className="field mt-1" value={shownAccess} onChange={(e) => setAccess(e.target.value)}>
                {ACCESS.map(([k, label, is]) => <option key={k} value={k}>{label} ({launches.filter(is).length})</option>)}
              </select>
            </label>
            <label className="text-[0.9375rem] font-semibold">
              Type
              <select className="field mt-1" value={facility} onChange={(e) => setFacility(e.target.value)}>
                <option value="all">All launches</option>
                <option value="ramp">Boat ramps</option>
                <option value="carry-in">Carry-in spots</option>
              </select>
            </label>
          </div>
        )}
        {tab === 'launch' && launches.length > 0 && !launches.some((p) => p.access === 'public') && (
          <p className="mt-3 text-[0.9375rem] text-ink">No launch here is listed as public. Check who owns a site before you go.</p>
        )}

        {list.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-panel px-4 py-5 text-[1rem] text-ink-2">
            {tab === 'water'
              ? water.community === 'ok' ? 'No named lakes or ponds found in our current data.' : "The lake list hasn't loaded."
              : launches.length ? 'No launches match these filters.'
              : nothingFailed ? 'No launches found in our current data. Other access points may exist nearby.'
              : "We couldn't load every launch list, so we can't say what's here."}
            {tab === 'launch' && !launches.length && (agency
              ? <> Try <a className="text-teal-soft underline underline-offset-2" href={agency.page} target="_blank" rel="noopener">{agency.name}</a> too.</>
              : " Your state's fish and wildlife agency may list more.")}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-[var(--line)] overflow-hidden rounded-[22px] border border-[var(--line)] bg-panel">
            {shown.map((p) => (
              <li key={p.id} className={active === p.id ? 'bg-raised' : ''}>
                <button type="button" className="flex min-h-[64px] w-full items-center gap-3 px-4 py-3 text-left" aria-expanded={active === p.id} onClick={() => setActive(active === p.id ? null : p.id)}>
                  <span className={`badge !h-10 !w-10 ${!p.access ? 'text-blue-soft' : p.access === 'public' ? 'text-teal-soft' : 'text-fair'}`}>{!p.access ? <Waves /> : p.facility === 'ramp' ? <Ramp /> : <Paddle />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold [overflow-wrap:anywhere]">{p.name}</span>
                    <span className={`block text-[0.9375rem] ${p.access && p.access !== 'public' ? 'text-fair' : 'text-ink-2'}`}>{subline(p)}</span>
                  </span>
                  <span className="shrink-0 text-[0.9375rem] text-ink-2 tabular">{miles(p.mi)}</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" className={`shrink-0 text-ink-2 ${active === p.id ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </button>
                {active === p.id && <Details p={p} isSpot={spot?.id === p.id} onSpot={onSpot} />}
              </li>
            ))}
          </ul>
        )}
        {!showAll && list.length > 12 && <button type="button" className="btn btn-quiet mt-3 w-full" onClick={() => setShowAll(true)}>Show all {list.length}</button>}
        {radius < 25 && <button type="button" className="btn btn-quiet mt-3 w-full" onClick={() => onRadius(25)}>Search 25 miles out</button>}
        <p className="mt-3 text-[0.9375rem] text-ink-2">Distances are straight-line, so the drive is longer.</p>
      </TabPanel>
    </div>
  )
}
