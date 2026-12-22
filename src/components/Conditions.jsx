import { useEffect, useRef, useState } from 'react'
import { compass, inHg, skyWord } from '../lib/scores.js'
import { fishActivity } from '../lib/pressure.js'
import { RatingChip } from './ScorePanel.jsx'
import { fmtTime } from '../lib/time.js'
import { Wind, Gauge, Thermo, Drop, Sunrise } from './icons.jsx'

function Tile({ icon, label, children, wide = false }) {
  return (
    <section className={`card flex flex-col p-4 ${wide ? 'col-span-2' : ''}`} aria-label={label}>
      <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink-3" style={{ fontFamily: 'var(--font-sans)' }}>
        <span className="text-ink-2">{icon}</span>
        {label}
      </h3>
      <div className="mt-2 flex-1">{children}</div>
    </section>
  )
}

const Big = ({ children }) => <p className="font-display text-[30px] font-bold leading-tight tabular">{children}</p>

function WindDial({ deg, speed }) {
  // Wind direction is where it comes from, so the arrow points the way it blows.
  return (
    <svg width="50" height="50" viewBox="-32 -32 64 64" aria-hidden="true" className="-mt-1 shrink-0">
      <circle r="28" fill="none" stroke="rgba(245,247,250,.12)" />
      {['N', 'E', 'S', 'W'].map((d, i) => (
        <text key={d} x={Math.sin((i * Math.PI) / 2) * 21} y={-Math.cos((i * Math.PI) / 2) * 21 + 3.5} textAnchor="middle" fontSize="9" fill="#8592AB" fontWeight="600">{d}</text>
      ))}
      <g transform={`rotate(${(deg ?? 0) + 180})`}>
        <path d="M0 -15 L5 -4 L1.4 -5.5 L1.4 13 L-1.4 13 L-1.4 -5.5 L-5 -4 Z" fill={speed > 15 ? '#FF8576' : '#00B8D4'} />
      </g>
    </svg>
  )
}

function Sparkline({ points, mark }) {
  const ref = useRef(null)
  const [w, setW] = useState(260)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth || 260))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const pts = points.filter((p) => p.p != null)
  if (pts.length < 2) return <div ref={ref} />
  const h = 44
  const min = Math.min(...pts.map((p) => p.p)) - 0.4
  const max = Math.max(...pts.map((p) => p.p)) + 0.4
  const t0 = pts[0].t
  const t1 = pts[pts.length - 1].t
  const x = (t) => ((t - t0) / (t1 - t0)) * (w - 8) + 4
  const y = (p) => h - 4 - ((p - min) / (max - min)) * (h - 8)
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.p).toFixed(1)}`).join('')
  const m = pts.find((p) => p.t === mark) ?? null
  return (
    <div ref={ref} className="mt-2 w-full">
      <svg width={w} height={h} aria-hidden="true">
        <path d={d} fill="none" stroke="#7EA9FF" strokeWidth="2" strokeLinejoin="round" />
        {m && <circle cx={x(m.t)} cy={y(m.p)} r="4" fill="#F5F7FA" stroke="#0B1426" strokeWidth="2" />}
      </svg>
    </div>
  )
}

function MoonGlyph({ phase, fraction }) {
  const r = 18
  const waxing = phase < 0.5
  const crescent = fraction < 0.5
  const rx = Math.abs(1 - 2 * fraction) * r
  const outer = waxing ? 1 : 0
  const term = waxing ? (crescent ? 0 : 1) : crescent ? 1 : 0
  const d = `M0 ${-r} A${r} ${r} 0 0 ${outer} 0 ${r} A${rx.toFixed(2)} ${r} 0 0 ${term} 0 ${-r}Z`
  return (
    <svg width="44" height="44" viewBox="-22 -22 44 44" aria-hidden="true" className="shrink-0">
      <circle r={r} fill="#1F2D4D" />
      {fraction > 0.02 && <path d={d} fill="#F5F7FA" />}
      <circle r={r} fill="none" stroke="rgba(245,247,250,.25)" />
    </svg>
  )
}

export function Conditions({ day, row }) {
  if (!row) return null
  const { offset, sun, moon } = day
  const { currentPressure: p, pressure3hAgo, pressure6hAgo } = row.pressure
  const activity = fishActivity(row.pressure)
  const change = (then) => `${p > then ? '+' : ''}${inHg(p - then).toFixed(2)}`
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Tile icon={<Wind width={16} height={16} />} label="Wind">
        <div className="flex items-start justify-between gap-1">
          <Big>{Math.round(row.wind_speed_10m)}<span className="ml-1 text-base font-semibold text-ink-3">mph</span></Big>
          <WindDial deg={row.wind_direction_10m} speed={row.wind_speed_10m} />
        </div>
        <p className="text-[13px] text-ink-2">From the {compass(row.wind_direction_10m)}</p>
        <p className="text-[13px] text-ink-2 tabular">Gusts {Math.round(row.wind_gusts_10m)} mph</p>
      </Tile>

      <Tile icon={<Gauge width={16} height={16} />} label="Pressure">
        <Big>{p ? inHg(p).toFixed(2) : '—'}<span className="ml-1 text-base font-semibold text-ink-3">inHg</span></Big>
        <p className="text-[13px] text-ink-2">
          {activity?.word ?? 'Trend not available'}
          {pressure3hAgo != null && <span className="text-ink-3 tabular"> · {change(pressure3hAgo)} in 3 hr</span>}
          {pressure6hAgo != null && <span className="text-ink-3 tabular">, {change(pressure6hAgo)} in 6 hr</span>}
        </p>
        <Sparkline points={day.pressure} mark={row.t} />
        {activity && (
          <p className="mt-2 flex flex-wrap items-center justify-between gap-1 text-[13px] text-ink-2">
            <span>Fish activity by pressure <span className="font-semibold text-ink tabular">{activity.score}</span></span>
            <RatingChip score={activity.score} />
          </p>
        )}
      </Tile>

      <Tile icon={<Thermo width={16} height={16} />} label="Air">
        <Big>{Math.round(row.temperature_2m)}°</Big>
        <p className="text-[13px] text-ink-2">Feels {Math.round(row.apparent_temperature)}°</p>
        <p className="text-[13px] text-ink-3 tabular">High {Math.round(day.hi)}° · Low {Math.round(day.lo)}°</p>
      </Tile>

      <Tile icon={<Drop width={16} height={16} />} label="Sky and rain">
        <p className="font-display text-[20px] font-bold leading-tight">{skyWord(row.weather_code)}</p>
        <p className="mt-1 text-[13px] text-ink-2 tabular">{row.precipitation_probability ?? 0}% chance of rain</p>
        <p className="text-[13px] text-ink-3 tabular">{row.cloud_cover}% cloud cover</p>
      </Tile>

      <Tile icon={<Sunrise width={16} height={16} />} label="Sun">
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-[14px] tabular">
          <dt className="text-ink-3">First light</dt><dd className="text-right">{sun.dawn ? fmtTime(sun.dawn, offset) : '—'}</dd>
          <dt className="text-ink-3">Sunrise</dt><dd className="text-right font-semibold">{sun.sunrise ? fmtTime(sun.sunrise, offset) : '—'}</dd>
          <dt className="text-ink-3">Sunset</dt><dd className="text-right font-semibold">{sun.sunset ? fmtTime(sun.sunset, offset) : '—'}</dd>
          <dt className="text-ink-3">Last light</dt><dd className="text-right">{sun.dusk ? fmtTime(sun.dusk, offset) : '—'}</dd>
        </dl>
      </Tile>

      <Tile icon={<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>} label="Moon">
        <div className="flex items-center gap-3">
          <MoonGlyph phase={moon.phase} fraction={moon.fraction} />
          <div>
            <p className="font-display text-[17px] font-bold leading-tight">{moon.name}</p>
            <p className="text-[13px] text-ink-2 tabular">{Math.round(moon.fraction * 100)}% lit</p>
          </div>
        </div>
        {moon.strong && <p className="mt-2 text-[13px] text-blue-soft">Strong solunar days</p>}
      </Tile>
    </div>
  )
}
