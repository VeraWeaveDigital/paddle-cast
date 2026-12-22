const memory = new Map()
const KEEP = 15 * 60 * 1000

/** Like getJSON, but shares one answer between callers for 15 minutes. Failures are never kept. */
export function getSharedJSON(url, ...rest) {
  const hit = memory.get(url)
  if (hit && Date.now() - hit.at < KEEP) return hit.answer
  const answer = getJSON(url, ...rest)
  memory.set(url, { at: Date.now(), answer })
  answer.catch(() => memory.delete(url))
  return answer
}

export async function getJSON(url, opts = {}, timeoutMs = 20000) {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(url, { ...opts, signal: ctrl.signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    clearTimeout(t)
  }
}
