/** Small per-device choices. Falls back quietly when storage is blocked. */
export const load = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(`paddlecast.${key}`)) ?? fallback
  } catch {
    return fallback
  }
}
export const save = (key, value) => {
  try {
    localStorage.setItem(`paddlecast.${key}`, JSON.stringify(value))
  } catch {
    /* private mode */
  }
}
export const MODEL_VERSION = '2026-12-22'

/** Relaxed judges wind most strictly, so it is what everyone starts with. */
export const DEFAULT_PLAN = { comfort: 'relaxed', tripHours: 2, marginHours: 1 }
