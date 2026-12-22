import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchWeather } from './lib/weather/index.js'
import { fetchAlerts } from './lib/alerts.js'
import { fetchWaterBody, waterKind } from './lib/water.js'
import { getJSON } from './lib/http.js'

const REFRESH = 30 * 60 * 1000
const RETRY = 5 * 60 * 1000

/** The current time, refreshed each minute and whenever the app comes back into view. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const tick = () => setNow(Date.now() / 1000)
    const onVisible = () => document.visibilityState === 'visible' && tick()
    const id = setInterval(tick, 60000)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', tick)
    return () => {
      clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', tick)
    }
  }, [])
  return now
}

/**
 * Forecast, official alerts and water readings for one place. Answers for a place that is no longer
 * selected are dropped, and a failed refresh keeps the last good forecast.
 */
export function usePlaceData(place, isSpot, now) {
  const key = place ? `${place.lat},${place.lon},${isSpot ? place.id : ''}` : null
  const [data, setData] = useState({ key: null })
  const current = useRef(null)
  const tried = useRef(0)

  const load = useCallback(async () => {
    if (!place) return
    current.current = key
    tried.current = Date.now()
    const put = (patch) => current.current === key && setData((d) => ({ ...(d.key === key ? d : { key }), ...patch }))
    put({ status: 'loading' })
    const kind = isSpot ? waterKind(place) : null
    const marine = kind === 'great-lake' || kind === 'coast'
    await Promise.all([
      fetchWeather(place.lat, place.lon).then((weather) => put({ weather, status: 'ready' }), () => put({ status: 'error' })),
      fetchAlerts(place.lat, place.lon, getJSON, { marine }).then((alerts) => put({ alerts })),
      isSpot && fetchWaterBody(place, getJSON).then((water) => put({ water })),
    ])
    // The place is identified by its key; a new object for the same place shouldn't reload.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  useEffect(() => {
    load()
  }, [load])

  const mine = data.key === key ? data : { key, status: 'loading' }
  useEffect(() => {
    if (document.visibilityState !== 'visible' || !mine.weather) return
    if (Date.now() - mine.weather.fetchedAt > REFRESH && Date.now() - tried.current > RETRY) load()
  }, [now, mine.weather, load])

  return { ...mine, reload: load }
}
