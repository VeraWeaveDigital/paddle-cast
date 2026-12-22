import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { fetchWeather } from './lib/weather/index.js'
import { fetchAlerts } from './lib/alerts.js'
import { fetchWaterBody, waterKind } from './lib/water.js'
import { getSharedJSON } from './lib/http.js'
import { candidates } from './lib/launches.js'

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
      fetchAlerts(place.lat, place.lon, getSharedJSON, { marine }).then((alerts) => put({ alerts })),
      isSpot && fetchWaterBody(place, getSharedJSON).then((water) => put({ water })),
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

/**
 * Water readings and boating alerts for the launches being compared. The forecast is shared, because
 * weather barely changes over a dozen miles. Returns null until every launch has been checked.
 */
export function useCompared(launches, areaAlerts, on) {
  const list = useMemo(() => (on && launches ? candidates(launches) : []), [launches, on])
  const key = list.map((p) => p.id).join()
  const [checked, setChecked] = useState(null)
  useEffect(() => {
    if (!key) {
      setChecked(null)
      return
    }
    let live = true
    Promise.all(
      list.map(async (launch) => {
        const kind = waterKind(launch)
        const open = kind === 'great-lake' || kind === 'coast'
        const [water, alerts] = await Promise.all([fetchWaterBody(launch, getSharedJSON), open ? fetchAlerts(launch.lat, launch.lon, getSharedJSON, { marine: true }) : null])
        return { launch, water, alerts }
      }),
    ).then((found) => live && setChecked(found))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  // When a slower list adds launches, the earlier comparison stays up until the new one is ready.
  return useMemo(() => (key ? (checked?.map((c) => ({ ...c, alerts: c.alerts ?? areaAlerts })) ?? null) : []), [key, checked, areaAlerts])
}
