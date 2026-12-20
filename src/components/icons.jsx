const base = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

export const Locate = (p) => (
  <svg {...base} {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
)
export const Pin = (p) => (
  <svg {...base} {...p}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
)
export const Refresh = (p) => (
  <svg {...base} {...p}><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" /><path d="M4 3v5h5" /><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" /><path d="M20 21v-5h-5" /></svg>
)
export const Directions = (p) => (
  <svg {...base} {...p}><path d="M12 2.8 21.2 12 12 21.2 2.8 12Z" /><path d="M9 14v-2.5a1.5 1.5 0 0 1 1.5-1.5H15" /><path d="m13 8 2 2-2 2" /></svg>
)
export const Close = (p) => (
  <svg {...base} {...p}><path d="M6 6l12 12M18 6 6 18" /></svg>
)
export const Wind = (p) => (
  <svg {...base} {...p}><path d="M3 8h11a3 3 0 1 0-3-3" /><path d="M3 12h16a3 3 0 1 1-3 3" /><path d="M3 16h7" /></svg>
)
export const Gauge = (p) => (
  <svg {...base} {...p}><path d="M4.5 18a9 9 0 1 1 15 0" /><path d="m12 13 4-4" /><circle cx="12" cy="13" r="1.2" /></svg>
)
export const Thermo = (p) => (
  <svg {...base} {...p}><path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0Z" /><path d="M12 9v7" /></svg>
)
export const Drop = (p) => (
  <svg {...base} {...p}><path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11Z" /></svg>
)
export const Sunrise = (p) => (
  <svg {...base} {...p}><path d="M5 16a7 7 0 0 1 14 0" /><path d="M2 20h20M12 3v3M4.2 8.2l1.6 1.6M19.8 8.2l-1.6 1.6" /></svg>
)
export const Paddle = (p) => (
  <svg {...base} {...p}><path d="M6.5 17.5 17.5 6.5" /><ellipse cx="19" cy="5" rx="2" ry="3.6" transform="rotate(45 19 5)" /><ellipse cx="5" cy="19" rx="2" ry="3.6" transform="rotate(45 5 19)" /></svg>
)
export const Fish = (p) => (
  <svg {...base} {...p}><path d="M3 12c3-4.5 8-6 12.5-3.5L21 5v14l-5.5-3.5C11 18 6 16.5 3 12Z" /><circle cx="8" cy="11" r=".9" fill="currentColor" /></svg>
)
export const Launch = (p) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#0B1426" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true" {...p}><path d="M3 15c2 2 4 2 6 0s4-2 6 0 4 2 6 0" /><path d="M5 10h14l-2 3H7Z" fill="#0B1426" /></svg>
)
