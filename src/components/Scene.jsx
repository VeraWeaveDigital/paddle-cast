import { useMemo } from 'react'

const SKY = {
  day: 'linear-gradient(#0C2A47, #14527A 55%, #2E8DA8)',
  gold: 'linear-gradient(#131C40, #4A3560 50%, #C9725F 82%, #FFB97A)',
  night: 'linear-gradient(#070E1D, #101F40 70%, #1B3358)',
  storm: 'linear-gradient(#141D2D, #2B3A50 60%, #4B5D75)',
  frozen: 'linear-gradient(#14233B, #35536F 60%, #8FB3C6)',
}
const HILLS = { day: ['#1D6A86', '#0F3E57'], gold: ['#6B4263', '#2B2447'], night: ['#13264A', '#0B1830'], storm: ['#35465C', '#1C293B'], frozen: ['#7C9DB2', '#3D5B76'] }
const WATER = { day: '#0F4A66', gold: '#3B2C50', night: '#0D1D38', storm: '#1B2A3D', frozen: '#CDE6F0' }
const STARS = [[8, 18], [17, 44], [26, 12], [35, 30], [47, 16], [55, 40], [63, 10], [72, 28], [81, 46], [90, 20], [96, 38], [41, 50]]

/** Which sky to draw. Anything that stops a launch outranks the time of day. */
export function sceneFor({ tone, frozen, now, sun }) {
  if (frozen) return 'frozen'
  if (sun?.dawn && (now < sun.dawn || now > sun.dusk)) return 'night'
  if (tone === 'stop') return 'storm'
  if (sun?.sunrise && (now < sun.sunrise + 2700 || now > sun.sunset - 3600)) return 'gold'
  return 'day'
}

/**
 * The shoreline behind the top of the page. Someone is out paddling only when the answer is Go.
 * Otherwise the kayak is pulled up on the bank. Decorative.
 */
export function Scene({ kind = 'day', paddling = false, className = '' }) {
  const [far, near] = HILLS[kind]
  const snow = useMemo(() => STARS.map(([x, y], i) => [x, y * 1.15, i % 3 ? 3 : 4]), [])
  return (
    <div className={`scene ${className}`} style={{ background: SKY[kind] }} aria-hidden="true">
      {kind === 'night' && STARS.map(([x, y], i) => <i key={x} className="absolute rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%`, width: i % 3 ? 2 : 3, height: i % 3 ? 2 : 3, opacity: i % 2 ? 0.45 : 0.8 }} />)}
      {kind === 'frozen' && snow.map(([x, y, r]) => <i key={x} className="snow absolute rounded-full bg-white/70" style={{ left: `${x}%`, top: `${y}%`, width: r, height: r }} />)}
      {(kind === 'gold' || kind === 'day') && <i className="absolute rounded-full" style={{ left: kind === 'gold' ? '40%' : '47%', bottom: kind === 'gold' ? 78 : 64, width: 36, height: 36, background: kind === 'gold' ? '#FFD9A0' : '#FFE9BD', opacity: kind === 'gold' ? 1 : 0.9 }} />}
      <svg className="absolute bottom-[34px] left-1/2 h-[74px] w-[max(100%,1200px)] -translate-x-1/2" viewBox="0 0 1200 74" preserveAspectRatio="none">
        <path d="M0 74V44C60 26 118 20 178 36S300 58 372 34 500 8 584 26 706 54 780 34 900 12 984 28 1120 50 1200 30V74Z" fill={far} />
        <path d="M0 74V60C70 48 130 52 200 58S330 44 410 54 560 66 640 54 780 44 860 56 1040 64 1110 52 1180 54 1200 56V74Z" fill={near} />
      </svg>
      <svg className="absolute bottom-[42px] left-1/2 h-[34px] w-[1200px] -translate-x-1/2" viewBox="0 0 1200 34" fill={near}>
        {[372, 388, 407, 421, 446, 742, 757, 779, 794, 812, 830, 300, 284, 905, 925].map((x, i) => <path key={x} d={`M${x} ${8 - (i % 3) * 3}l${6 + (i % 2) * 2} 26h-${12 + (i % 2) * 4}Z`} />)}
      </svg>
      <div className="absolute inset-x-0 bottom-0 h-[42px]" style={{ background: `linear-gradient(${WATER[kind]}, var(--color-navy))` }} />
      {/* Two sets of ripples crossing like threads */}
      {kind !== 'frozen' && (
        <svg className="absolute bottom-0 left-1/2 h-[38px] w-[1200px] -translate-x-1/2" viewBox="0 0 1200 38" fill="none" stroke="#F5F7FA" strokeLinecap="round" strokeWidth="1.6">
          {Array.from({ length: 24 }, (_, i) => <path key={i} opacity={0.24 - (i % 3) * 0.06} d={`M${i * 52 + (i % 3) * 14} ${8 + (i % 3) * 10}q7 -4 14 0t14 0`} />)}
        </svg>
      )}
      <div className="absolute inset-x-0 bottom-0 mx-auto h-[96px] max-w-5xl">
        <svg className="absolute bottom-[6px] right-3 h-[92px] w-[164px] sm:right-10" overflow="visible" viewBox="0 0 164 92">{paddling ? <Paddler /> : <Ashore frozen={kind === 'frozen'} />}</svg>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[22px] bg-gradient-to-b from-transparent to-navy" />
    </div>
  )
}

const Hull = () => (
  <>
    <path d="M4 58C34 68 58 67 82 67S130 68 160 58C152 78 122 82 82 82S12 78 4 58Z" fill="#00B8D4" />
    <path d="M4 58C34 68 58 67 82 67S130 68 160 58C158 63 155 66 152 69 126 72 38 72 12 69 9 66 6 63 4 58Z" fill="#8BE6F3" />
    <ellipse cx="82" cy="68" rx="20" ry="3.4" fill="#0B1426" />
  </>
)

function Paddler() {
  return (
    <g className="bob">
      <path d="M66 69C65 50 71 40 82 40S99 50 98 69Z" fill="#FF8576" />
      <path d="M75 42v26M89 42v26" stroke="#F5F7FA" strokeWidth="2.4" opacity=".85" />
      <circle cx="82" cy="28" r="10.5" fill="#E9B48C" />
      <path d="M69 25.5C73 12 92 12 95 25.5L101 27.5 64 27.5Z" fill="#F2C14E" />
      <path d="M30 37 134 59" stroke="#F5F7FA" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="25" cy="36" rx="12" ry="5.4" transform="rotate(12 25 36)" fill="#4285F4" />
      <ellipse cx="139" cy="60" rx="12" ry="5.4" transform="rotate(12 139 60)" fill="#4285F4" />
      <path d="M72 46C64 50 60 48 57 43M93 47C99 53 104 55 109 54" stroke="#E9B48C" strokeWidth="6.5" strokeLinecap="round" fill="none" />
      <Hull />
      <path d="M0 83c10-4 18 3 28 0s18 3 28 0 18 3 28 0 18 3 28 0 18 3 28 0 14 2 24 0" stroke="#F5F7FA" strokeWidth="2" strokeLinecap="round" fill="none" opacity=".5" />
    </g>
  )
}

function Ashore({ frozen }) {
  const bank = frozen ? '#F5F7FA' : '#22324F'
  return (
    <>
      {frozen ? <ellipse cx="80" cy="76" rx="92" ry="7" fill="#9FC3D4" opacity=".7" /> : <path d="M-30 90C0 70 60 66 96 69S152 74 200 66 330 58 700 62V90Z" fill={bank} />}
      <g transform="rotate(-7 82 60) translate(8 6) scale(.9)"><Hull /></g>
      <path d="M128 75 144 21" stroke="#F5F7FA" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="145.5" cy="16" rx="5.4" ry="12" transform="rotate(16 145.5 16)" fill="#4285F4" />
      <path d={frozen ? 'M2 80C18 66 34 74 52 72S96 78 112 72 140 64 160 80Z' : 'M-30 91C0 80 60 79 104 81S160 82 200 76 330 68 700 72V91Z'} fill={bank} />
      {frozen && <path d="M34 60c16 5 30 5 44 4" stroke="#F5F7FA" strokeWidth="5" strokeLinecap="round" fill="none" />}
    </>
  )
}
