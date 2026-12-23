import { useEffect, useState } from 'react'
import { Book, Clock, Map, Paddle } from './icons.jsx'

const STOPS = [
  ['decision', 'Now', Paddle],
  ['day-h', 'Plan', Clock],
  ['water-h', 'Map', Map],
]

/** Thumb-reach navigation on phones. The page is one long scroll, so these jump along it. */
export function TabBar({ onTrips }) {
  const [at, setAt] = useState('decision')
  useEffect(() => {
    let frame = 0
    const look = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        const passed = STOPS.filter(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < window.innerHeight * 0.4)
        setAt(passed.at(-1)?.[0] ?? 'decision')
      })
    }
    look()
    window.addEventListener('scroll', look, { passive: true })
    return () => {
      window.removeEventListener('scroll', look)
      cancelAnimationFrame(frame)
    }
  }, [])
  const go = (id) => (e) => {
    e.preventDefault()
    if (id === 'decision') window.scrollTo({ top: 0 })
    else document.getElementById(id)?.scrollIntoView({ block: 'start' })
    document.getElementById(id)?.focus({ preventScroll: true })
  }
  return (
    <nav className="tabbar" aria-label="Sections">
      {STOPS.map(([id, label, Icon]) => (
        <a key={id} href={`#${id}`} onClick={go(id)} aria-current={at === id ? 'location' : undefined}><span><Icon width={22} height={22} /></span>{label}</a>
      ))}
      <button type="button" onClick={onTrips} aria-label="My Trips"><span><Book width={22} height={22} /></span>Trips</button>
    </nav>
  )
}
