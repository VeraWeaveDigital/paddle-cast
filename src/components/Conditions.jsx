import { useEffect, useRef, useState } from 'react'
import { compass, inHg, skyWord } from '../lib/scores.js'
import { pressureWord } from '../lib/pressure.js'
import { fmtTime } from '../lib/time.js'
import { Wind, Gauge, Thermo, Sky, Sunrise } from './icons.jsx'

function Tile({ icon, label, wide, children }) {
  return (
    <section className={`card flex flex-col p-4 ${wide ? 'min-[21em]:col-span-2' : ''}`} aria-label={label}>
      <h3 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-ink-2" style={{ fontFamily: 'var(--font-sans)', letterSpacing: 0 }}>
        <span className="badge text-teal-soft">{icon}</span>
        {label}
      </h3>
      <div className="mt-2 flex-1">{children}</div>
    </section>
  )
}

const Big = ({ children }) => <p className="font-display text-[1.75rem] font-bold leading-tight tabular">{children}</p>
const Unit = ({ children }) => <span className="ml-1 text-base font-semibold text-ink-2">{children}</span>
const Line = ({ children }) => <p className="text-[0.9375rem] text-ink-2 tabular">{children}</p>

function WindDial({ deg, speed }) {
  // Wind direction is where it comes from, so the arrow points the way it blows.
  return (
    <svg width="60" height="60" viewBox="-32 -32 64 64" aria-hidden="true" className="-mt-2 shrink-0">
      <circle r="28" fill="none" stroke="rgba(245,247,250,.12)" />
      {['N', 'E', 'S', 'W'].map((d, i) => (
        <text key={d} x={Math.sin((i * Math.PI) / 2) * 21} y={-Math.cos((i * Math.PI) / 2) * 21 + 3.5} textAnchor="middle" fontSize="9" fill="#B4BED0" fontWeight="600">{d}</text>
      ))}
      <g transform={`rotate(${deg + 180})`}>
        <path d="M0 -15 L5 -4 L1.4 -5.5 L1.4 13 L-1.4 13 L-1.4 -5.5 L-5 -4 Z" fill={speed > 15 ? '#FF8585' : '#00B8D4'} />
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

/** Where the sun is between sunrise and sunset. Below the line it is down. */
function SunArc({ sun, at }) {
  if (!sun.sunrise || !sun.sunset) return null
  const f = (at - sun.sunrise) / (sun.sunset - sun.sunrise)
  const up = f >= 0 && f <= 1
  const angle = Math.PI * (1 - Math.max(0, Math.min(1, f)))
  return (
    <svg viewBox="0 0 280 74" className="mb-2 block h-[74px] w-full" aria-hidden="true">
      <path d="M20 66A120 56 0 0 1 260 66" fill="none" stroke="rgba(245,247,250,.2)" strokeWidth="2" strokeDasharray="2 6" strokeLinecap="round" />
      {up && <path d="M20 66A120 56 0 0 1 260 66" fill="none" stroke="#FFC66D" strokeWidth="2.5" strokeLinecap="round" pathLength="100" strokeDasharray={`${f * 100} 200`} />}
      <path d="M4 66H276" stroke="rgba(245,247,250,.2)" strokeWidth="1.5" />
      <circle cx={140 + 120 * Math.cos(angle)} cy={66 - 56 * Math.sin(angle)} r="7" fill={up ? '#FFC66D' : '#33456B'} stroke="#101B31" strokeWidth="3" />
    </svg>
  )
}

const None = () => <p className="font-display text-[1.25rem] font-bold leading-tight text-ink-2">Not available</p>
const deg = (v) => (v == null ? 'not available' : `${Math.round(v)}°`)

export function Conditions({ day, row }) {
  const { tz, sun, moon } = day
  const { currentPressure: p, pressure3hAgo, pressure6hAgo } = row.pressure
  const change = (then) => `${p > then ? '+' : ''}${inHg(p - then).toFixed(2)}`
  const time = (t) => (t ? fmtTime(t, tz) : 'None')
  const from = compass(row.wind_direction_10m)
  return (
    <div className="grid grid-cols-1 gap-3 min-[21em]:grid-cols-2 lg:grid-cols-4">
      <Tile icon={<Wind width={18} height={18} />} label="Wind">
        {row.wind_speed_10m == null ? (
          <None />
        ) : (
          <div className="flex items-start justify-between gap-1">
            <Big>{Math.round(row.wind_speed_10m)}<Unit>mph</Unit></Big>
            {from && <WindDial deg={row.wind_direction_10m} speed={row.wind_speed_10m} />}
          </div>
        )}
        <Line>{from ? `From the ${from}` : 'Direction not available'}</Line>
        <Line>{row.wind_gusts_10m == null ? 'Gusts not available' : `Gusts ${Math.round(row.wind_gusts_10m)} mph`}</Line>
      </Tile>

      <Tile icon={<Thermo width={18} height={18} />} label="Air">
        {row.temperature_2m == null ? <None /> : <Big>{Math.round(row.temperature_2m)}°</Big>}
        <Line>Feels like {deg(row.apparent_temperature)}</Line>
        {day.hi != null && <Line>High {deg(day.hi)}, low {deg(day.lo)}</Line>}
      </Tile>

      <Tile icon={<Sky code={row.weather_code} dark={row.t < (sun.dawn ?? 0) || row.t > (sun.dusk ?? Infinity)} width={18} height={18} />} label="Sky and rain">
        <p className="font-display text-[1.125rem] font-bold leading-tight">{skyWord(row.weather_code)}</p>
        <Line>{row.precipitation_probability == null ? 'Rain chance not available' : `${Math.round(row.precipitation_probability)}% chance of rain or snow`}</Line>
        <Line>{row.visibility == null ? 'Visibility not available' : row.visibility >= 16000 ? 'Clear for 10+ miles' : `Visibility ${(row.visibility / 1609.34).toFixed(1)} mi`}</Line>
      </Tile>

      <Tile icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" /></svg>} label="Moon">
        <div className="flex flex-row-reverse items-start justify-between gap-2">
          <MoonGlyph phase={moon.phase} fraction={moon.fraction} />
          <div>
            <p className="font-display text-[1.125rem] font-bold leading-tight">{moon.name}</p>
            <Line>{Math.round(moon.fraction * 100)}% lit</Line>
          </div>
        </div>
      </Tile>

      <Tile icon={<Gauge width={18} height={18} />} label="Pressure" wide>
        <div className="flex flex-wrap items-end justify-between gap-x-4">
          <div>
            {p == null ? <None /> : <Big>{inHg(p).toFixed(2)}<Unit>inHg</Unit></Big>}
            <Line>{pressureWord(row.pressure) ?? 'Trend unknown'}</Line>
          </div>
          <div className="text-right">
            {p != null && pressure3hAgo != null && <Line>{change(pressure3hAgo)} in 3 hr</Line>}
            {p != null && pressure6hAgo != null && <Line>{change(pressure6hAgo)} in 6 hr</Line>}
          </div>
        </div>
        <Sparkline points={day.pressure} mark={row.t} />
      </Tile>

      <Tile icon={<Sunrise width={18} height={18} />} label="Sun" wide>
        <SunArc sun={sun} at={row.t} />
        <dl className="grid grid-cols-2 gap-x-6 gap-y-0.5 text-[0.9375rem] tabular">
          {[['Sunrise', sun.sunrise], ['Sunset', sun.sunset], ['First light', sun.dawn], ['Last light', sun.dusk]].map(([name, t], i) => (
            <div key={name} className="flex flex-wrap justify-between gap-x-2"><dt className="text-ink-2">{name}</dt><dd className={i < 2 ? 'font-semibold' : ''}>{time(t)}</dd></div>
          ))}
        </dl>
      </Tile>
    </div>
  )
}
