import { useState } from 'react'
import { Locate } from './icons.jsx'

/** GPS button plus a zip code form. Used on the welcome screen and in the change-location sheet. */
export function LocationPicker({ onGps, onZip, busy, error, compact = false }) {
  const [zip, setZip] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (zip.trim()) onZip(zip.trim())
  }
  return (
    <div className="space-y-4">
      <button type="button" className="btn btn-primary w-full !min-h-[52px] text-base" onClick={onGps} disabled={!!busy}>
        <Locate />
        {busy === 'gps' ? 'Finding you…' : 'Use my location'}
      </button>
      <div className="flex items-center gap-3 text-sm text-ink-3">
        <span className="h-px flex-1 bg-[var(--line-2)]" />
        or enter a zip code
        <span className="h-px flex-1 bg-[var(--line-2)]" />
      </div>
      <form className="flex gap-2" onSubmit={submit}>
        <label htmlFor={compact ? 'zip-sheet' : 'zip'} className="sr-only">Zip code or town</label>
        <input
          id={compact ? 'zip-sheet' : 'zip'}
          className="field tabular"
          inputMode="numeric"
          autoComplete="postal-code"
          placeholder="Zip code, like 55401"
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          maxLength={40}
        />
        <button className="btn btn-quiet shrink-0 !rounded-[14px] !min-h-[48px]" disabled={!!busy || !zip.trim()}>
          {busy === 'zip' ? 'Looking…' : 'Go'}
        </button>
      </form>
      {error && (
        <p role="alert" className="rounded-xl border border-poor/40 bg-poor/10 px-3.5 py-2.5 text-sm text-ink">
          {error}
        </p>
      )}
    </div>
  )
}
