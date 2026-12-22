const FREEZING = 32
// A week averaging below this leaves most lakes and rivers dangerously cold, however nice the afternoon is.
const COLD_WATER_WEEK = 45

/**
 * How winter affects one local day.
 * There is no free live water-temperature feed for small lakes, so the past week's average air
 * temperature stands in for it: water warms and cools days behind the air.
 *
 * off:  not a paddling day at all, because the lake is likely frozen or daytime never gets above freezing
 * iced: the lake itself is likely frozen, even if the air has warmed up since
 * cold: open water, but likely cold enough to be dangerous
 */
export function coldOutlook(hours, start, lit) {
  const week = hours.filter((h) => h.t >= start - 7 * 86400 && h.t < start && h.temperature_2m != null)
  const weekMean = week.length >= 72 ? week.reduce((s, h) => s + h.temperature_2m, 0) / week.length : null
  const temps = lit.map((h) => h.temperature_2m).filter((t) => t != null)
  const iced = weekMean != null && weekMean <= FREEZING
  const off = iced || (temps.length > 0 && freezing(Math.max(...temps)))
  return { weekMean, iced, off, cold: !off && weekMean != null && weekMean <= COLD_WATER_WEEK }
}

// Rounded, so an hour that reads 32° on screen always counts as freezing.
const freezing = (t) => Math.round(t) <= FREEZING
export const isFreezing = (h) => h?.temperature_2m != null && freezing(h.temperature_2m)

/** One or two plain sentences explaining an off day or a freezing hour. */
export function offReason(cold, temp, place) {
  const t = Math.round(temp)
  const at = place === 'Your location' ? 'where you are' : `in ${place}`
  if (cold.iced && !freezing(temp)) {
    return `It's up to ${t}° ${at}, but the past week averaged ${Math.round(cold.weekMean)}°. The lake hasn't forgotten, and it's likely still iced over.`
  }
  if (cold.iced) return `It's ${t}° ${at}, and the lake is likely frozen. Unless you want to freeze too, leave the kayak in the garage.`
  if (!freezing(temp)) return `It's ${t}° ${at}, but daylight stays below freezing. Unless you want to freeze, leave the kayak in the garage.`
  return `It's ${t}° ${at}. Unless you want to freeze, leave the kayak in the garage${cold.off ? '' : ' until it warms up'}.`
}
