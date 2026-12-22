// Official alerts from the National Weather Service. Free, US only, no key.

/** Alerts that matter to someone in a kayak. Others, like air quality, are left out. */
const RELEVANT =
  /tornado|thunderstorm|flood|hurricane|tropical|surge|gale|storm|small craft|seas|marine|wind|fog|ice|freez|blizzard|snow|squall|cold|heat|surf|rip current|beach|lakeshore|dust|tsunami|low water|brisk/i
/** Advisories that already mean "not in a small boat". Every relevant Warning blocks too. */
/** Hazards of open shorelines. They say nothing about an inland lake that shares the county. */
const SURF = /rip current|surf|beach|lakeshore|surge/i
const BLOCKING = /small craft|lake wind|wind advisory|brisk wind|dense fog advisory|rip current|high surf|flood advisory/i

export function readAlerts(json) {
  if (!Array.isArray(json?.features)) throw new Error('alerts')
  return json.features.flatMap(({ id, properties: p }) => {
    if (!p?.event || !RELEVANT.test(p.event) || p.status !== 'Actual' || p.messageType === 'Cancel') return []
    const from = Date.parse(p.onset ?? p.effective) / 1000
    const to = Date.parse(p.ends ?? p.expires) / 1000
    if (!Number.isFinite(from) || !Number.isFinite(to)) return []
    return [{
      id,
      event: p.event,
      from,
      to,
      blocks: /warning$/i.test(p.event) || BLOCKING.test(p.event),
      surf: SURF.test(p.event),
      headline: p.headline ?? p.event,
      area: p.areaDesc ?? '',
      url: 'https://www.weather.gov/alerts',
    }]
  })
}

export const alertsFor = (list, from, to) => list.filter((a, i) => a.from < to && a.to > from && list.findIndex((b) => b.event === a.event && b.from < to && b.to > from) === i)

const MARINE = /small craft|gale|marine|seas|^storm|hurricane|tropical|brisk|freezing spray|low water|lakeshore/i
const OFFSETS = [[0.12, 0], [-0.12, 0], [0, 0.16], [0, -0.16]] // about 8 miles each way

/** `status` tells a failed check apart from a clear one. */
export async function fetchAlerts(lat, lon, getJSON, { marine = false } = {}) {
  const at = async (la, lo) => readAlerts(await getJSON(`https://api.weather.gov/alerts/active?point=${la.toFixed(4)},${lo.toFixed(4)}`, {}, 12000))
  try {
    // A shoreline point only gets land alerts. Boating alerts belong to the water beside it, so look there too.
    const [here, ...around] = await Promise.all([at(lat, lon), ...(marine ? OFFSETS.map(([a, b]) => at(lat + a, lon + b)) : [])])
    const list = [...here]
    for (const a of around.flat()) if (MARINE.test(a.event) && !list.some((b) => b.id === a.id)) list.push(a)
    return { status: 'ok', list, checkedAt: Date.now() }
  } catch {
    return { status: 'error', list: [], checkedAt: Date.now() }
  }
}
