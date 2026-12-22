import { useState } from 'react'
import { Locate } from './icons.jsx'

/** GPS button plus a zip code form. Used on the welcome screen and in the change-location sheet. */
export function LocationPicker({ onGps, onSearch, onChoose, choices, busy, error, compact = false }) {
  const [zip, setZip] = useState('')
  const submit = (e) => {
    e.preventDefault()
    if (zip.trim()) onSearch(zip)
  }
  return (
    <div className="space-y-4">
      <button type="button" className="btn btn-primary w-full !min-h-[52px] text-base" onClick={onGps} disabled={!!busy}>
        <Locate />
        {busy === 'gps' ? 'Finding you…' : 'Use my location'}
      </button>
      <div className="flex items-center gap-3 text-[0.9375rem] text-ink-2">
        <span className="h-px flex-1 bg-[var(--line-2)]" />
        or enter a zip code or town
        <span className="h-px flex-1 bg-[var(--line-2)]" />
      </div>
      <form className="flex gap-2" onSubmit={submit}>
        <label htmlFor={compact ? 'zip-sheet' : 'zip'} className="sr-only">Zip code or town</label>
        <input
          id={compact ? 'zip-sheet' : 'zip'}
          className="field tabular"
          autoComplete="postal-code"
          placeholder="55401 or Tampa, FL"
          value={zip}
          onChange={(e) => setZip(e.target.value)}
          maxLength={60}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'pick-error' : undefined}
        />
        <button className="btn btn-quiet shrink-0 !rounded-[14px] !min-h-[48px]" disabled={busy === 'zip' || !zip.trim()}>
          {busy === 'zip' ? 'Looking…' : 'Go'}
        </button>
      </form>
      {choices?.length > 1 && (
        <div role="group" aria-label="Which one?">
          <p className="text-[0.9375rem] font-semibold" role="status">Which one?</p>
          <ul className="mt-2 grid gap-2">
            {choices.map((c) => (
              <li key={c.name}><button type="button" className="btn btn-quiet w-full" onClick={() => onChoose(c)}>{c.name}</button></li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <p id="pick-error" role="alert" className="rounded-xl border border-poor/40 bg-poor/10 px-3.5 py-2.5 text-[0.9375rem] text-ink">
          {error}
        </p>
      )}
    </div>
  )
}
