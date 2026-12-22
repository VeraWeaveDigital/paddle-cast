import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import { directionsUrl, appleMapsUrl } from '../lib/api.js'
import { Directions } from './icons.jsx'

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
const launchSvg =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0B1426" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M7 17 17 7"/><ellipse cx="18.6" cy="5.4" rx="1.9" ry="3.4" transform="rotate(45 18.6 5.4)" fill="#0B1426"/><ellipse cx="5.4" cy="18.6" rx="1.9" ry="3.4" transform="rotate(45 5.4 18.6)" fill="#0B1426"/></svg>'
const miles = (m) => (m < 0.1 ? '< 0.1 mi' : `${m < 10 ? m.toFixed(1) : Math.round(m)} mi`)

function subline(p) {
  if (p.kind === 'water') return p.type
  return [p.kindWord, p.near && `on ${p.near}`, p.access === 'private' && 'Private', p.access === 'fee' && 'Fee', p.access === 'alert' && 'May be closed'].filter(Boolean).join(' · ')
}

function MapView({ loc, items, activeId, onPick, off }) {
  const box = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)
  const markers = useRef(new Map())

  useEffect(() => {
    const m = L.map(box.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, tap: true })
    // OpenStreetMap's standard tiles, recolored to night tones in CSS so the map sits in the navy UI.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'night-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m)
    m.attributionControl.setPrefix(false)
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
        p.kind === 'launch'
          ? L.divIcon({ className: off ? 'pin-launch is-off' : 'pin-launch', html: `<span>${launchSvg}</span>`, iconSize: [30, 30], iconAnchor: [15, 34], popupAnchor: [0, -30] })
          : L.divIcon({ className: 'pin-water', html: '<span></span>', iconSize: [14, 14], popupAnchor: [0, -8] })
      const mk = L.marker([p.lat, p.lon], { icon, title: p.name, alt: p.name, riseOnHover: true })
      mk.bindPopup(
        `<strong>${esc(p.name)}</strong><br><span style="color:#B4BED0">${esc(subline(p))} · ${esc(miles(p.mi))}</span><br><a class="pop-dir" href="${directionsUrl(p.lat, p.lon)}" target="_blank" rel="noopener">Directions →</a>`,
      )
      mk.on('click', () => onPick(p.id, false))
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
      map.current.flyTo(mk.getLatLng(), Math.max(map.current.getZoom(), 13), { animate: !reduce, duration: 0.6 })
      mk.openPopup()
    }
  }, [activeId])

  return <div ref={box} className="h-[300px] w-full sm:h-[380px]" role="region" aria-label="Map of nearby lakes and launches" />
}

export function WaterNearby({ loc, water, status, onRetry, off = false }) {
  const [tab, setTab] = useState('launch')
  const [active, setActive] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const mapRef = useRef(null)

  const launches = water?.launches ?? []
  const waters = water?.waters ?? []
  const list = tab === 'launch' ? launches : waters
  const all = [...launches, ...waters]

  const pick = (id, scroll = true) => {
    setActive(id)
    if (scroll) mapRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
  }

  return (
    <div>
      <div ref={mapRef} className="card overflow-hidden p-1.5">
        {status === 'loading' && (
          <div className="skeleton grid h-[300px] place-items-center p-6 text-center sm:h-[380px]" role="status">
            <p className="max-w-[30ch] text-[14px] text-ink-2">Searching for lakes and launches. The first look at a new spot can take up to a minute.</p>
          </div>
        )}
        {status === 'error' && (
          <div className="grid h-[220px] place-items-center p-6 text-center">
            <div>
              <p className="font-display font-semibold">Couldn't reach OpenStreetMap</p>
              <p className="mt-1 text-sm text-ink-2">OpenStreetMap's free lake and launch service is overloaded right now. Weather and scores above are unaffected.</p>
              <button className="btn btn-quiet mt-4" onClick={onRetry}>Try again</button>
            </div>
          </div>
        )}
        {status === 'ready' && <MapView loc={loc} items={all} activeId={active} onPick={pick} off={off} />}
      </div>

      {status === 'ready' && (
        <>
          <div className="mt-5 inline-flex rounded-full border border-[var(--line-2)] p-1" role="tablist" aria-label="Show">
            {[
              ['launch', `Launches`, launches.length],
              ['water', `Lakes and ponds`, waters.length],
            ].map(([k, label, n]) => (
              <button
                key={k}
                role="tab"
                aria-selected={tab === k}
                className={`min-h-[40px] rounded-full px-4 text-[14px] font-semibold transition-colors ${tab === k ? 'bg-teal text-navy' : 'text-ink-2 hover:text-ink'}`}
                onClick={() => {
                  setTab(k)
                  setShowAll(false)
                }}
              >
                {label} <span className="tabular opacity-75">{n}</span>
              </button>
            ))}
          </div>

          {list.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-panel px-4 py-5 text-[15px] text-ink-2">
              {tab === 'launch'
                ? 'No mapped launches within 12 miles. Many small put-ins are not in OpenStreetMap yet, so check the lakes tab and the shoreline near parks.'
                : water.lakesMissing
                  ? "OpenStreetMap's lake list is overloaded right now. Try again in a few minutes."
                  : 'No named lakes or ponds within 12 miles.'}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-[var(--line)] overflow-hidden rounded-[22px] border border-[var(--line)] bg-panel">
              {(showAll ? list : list.slice(0, 12)).map((p) => (
                <li key={p.id} className={`flex items-center gap-3 px-4 py-3 ${active === p.id ? 'bg-raised' : ''}`}>
                  <button className="flex flex-1 items-center gap-3 text-left" onClick={() => pick(p.id)} aria-label={`Show ${p.name} on the map`}>
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular ${p.kind === 'launch' ? 'bg-teal/15 text-teal-soft' : 'bg-blue/15 text-blue-soft'}`}>
                      {p.mi < 10 ? p.mi.toFixed(1) : Math.round(p.mi)}
                    </span>
                    <span className="min-w-0">
                      <span className={`block truncate font-semibold ${p.unnamed ? 'text-ink-2' : ''}`}>{p.name}</span>
                      <span className="block truncate text-[13px] text-ink-3">{subline(p)} · {miles(p.mi)}</span>
                    </span>
                  </button>
                  <a className={`btn ${off ? 'btn-quiet' : 'btn-primary'} shrink-0 !min-h-[40px] !px-3.5 text-[14px]`} href={directionsUrl(p.lat, p.lon)} target="_blank" rel="noopener" aria-label={`Directions to ${p.name} in Google Maps`}>
                    <Directions width={16} height={16} />
                    <span className="hidden min-[380px]:inline">Go</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {!showAll && list.length > 12 && (
            <button className="btn btn-quiet mt-3 w-full" onClick={() => setShowAll(true)}>
              Show all {list.length}
            </button>
          )}
          {list.length > 0 && (
            <p className="mt-3 text-[13px] text-ink-3">
              Distances are straight-line. Directions open in Google Maps;{' '}
              {active && all.find((x) => x.id === active) ? (
                <a className="text-teal-soft underline underline-offset-2" href={appleMapsUrl(all.find((x) => x.id === active).lat, all.find((x) => x.id === active).lon, all.find((x) => x.id === active).name)} target="_blank" rel="noopener">
                  open the selected spot in Apple Maps
                </a>
              ) : (
                'select a spot to open it in Apple Maps'
              )}
              .
            </p>
          )}
        </>
      )}
    </div>
  )
}
