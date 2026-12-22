import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { comfortHint, deleteAllTrips, deleteTrip, DIFFICULTY, exportTrips, importTrips, listTrips, MATCHES, OUTCOMES, preparePhoto, readBackup, saveError, saveTrip } from '../lib/journal.js'
import { COMFORT } from '../lib/scores.js'

const label = 'block text-[0.9375rem] font-semibold'
const num = (v) => (v === '' || v == null ? null : Number(v))
const niceDate = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

function Photo({ blob, alt, className }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url && <img src={url} alt={alt} className={className} />
}

function Select({ name, value, options, onChange, children }) {
  return (
    <label className={label}>{children}
      <select name={name} className="field mt-1" value={value} onChange={(e) => onChange(e.target.value)}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
    </label>
  )
}

function Editor({ start, onSaved, onCancel }) {
  const [t, setT] = useState(start)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (v) => setT((o) => ({ ...o, [k]: v }))
  const text = (k) => ({ value: t[k] ?? '', onChange: (e) => set(k)(e.target.value) })

  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 6 - t.photos.length)
    e.target.value = ''
    setBusy(true)
    const done = await Promise.allSettled(files.map(preparePhoto))
    setT((o) => ({ ...o, photos: [...o.photos, ...done.flatMap((d) => d.value ?? [])] }))
    setError(done.some((d) => d.status === 'rejected') ? "One of those photos couldn't be read." : null)
    setBusy(false)
  }
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await saveTrip({ ...t, hours: num(t.hours), catches: num(t.catches) })
      navigator.storage?.persist?.().catch(() => {})
      onSaved()
    } catch (err) {
      setError(saveError(err))
      setBusy(false)
    }
  }
  return (
    <form className="mt-4 space-y-4" onSubmit={submit}>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>Date<input type="date" required className="field mt-1" {...text('date')} /></label>
        <Select name="outcome" value={t.outcome} options={OUTCOMES} onChange={set('outcome')}>What happened</Select>
      </div>
      <label className={label}>Place<input className="field mt-1" maxLength={200} {...text('place')} /></label>
      {t.lat != null && (
        <p className="text-[0.9375rem] text-ink-2">
          Saved with this spot's map position.{' '}
          <button type="button" className="min-h-[44px] font-semibold text-teal-soft underline underline-offset-2" onClick={() => setT((o) => ({ ...o, lat: null, lon: null }))}>Leave it out</button>
        </p>
      )}
      {t.forecast && <Forecast f={t.forecast} />}
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={label}>Hours out<input type="number" min="0" max="48" step="0.25" inputMode="decimal" className="field mt-1" {...text('hours')} /></label>
        <label className={label}>Fishing for<input className="field mt-1" maxLength={200} {...text('species')} /></label>
        <label className={label}>Fish caught<input type="number" min="0" max="10000" step="1" inputMode="numeric" className="field mt-1" {...text('catches')} /></label>
      </div>
      <label className={label}>Actual wind, waves and weather<textarea rows={2} maxLength={2000} className="field mt-1 !py-2" {...text('conditions')} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select name="difficulty" value={t.difficulty} options={DIFFICULTY} onChange={set('difficulty')}>How hard was it?</Select>
        <Select name="match" value={t.match} options={MATCHES} onChange={set('match')}>Did the forecast match?</Select>
      </div>
      <label className={label}>Notes<textarea rows={3} maxLength={10000} className="field mt-1 !py-2" {...text('notes')} /></label>
      <div>
        <label className={label}>Photos, up to 6<input type="file" accept="image/*" multiple className="mt-1 block w-full text-[0.9375rem] font-normal file:mr-3 file:min-h-[44px] file:rounded-full file:border-0 file:bg-raised file:px-4 file:font-semibold file:text-ink" onChange={addPhotos} disabled={busy || t.photos.length >= 6} /></label>
        {t.photos.length > 0 && (
          <ul className="mt-3 grid grid-cols-3 gap-2">
            {t.photos.map((p, i) => (
              <li key={i}>
                <Photo blob={p} alt={`Trip photo ${i + 1}`} className="aspect-square w-full rounded-xl object-cover" />
                <button type="button" className="min-h-[44px] w-full text-[0.9375rem] text-poor" aria-label={`Remove photo ${i + 1}`} onClick={() => set('photos')(t.photos.filter((_, j) => j !== i))}>Remove</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {error && <p role="alert" className="rounded-xl border border-poor/50 bg-poor/10 px-3.5 py-2.5 text-[0.9375rem]">{error}</p>}
      <div className="flex gap-3">
        <button className="btn btn-primary flex-1" disabled={busy}>Save trip</button>
        <button type="button" className="btn btn-quiet" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function Forecast({ f }) {
  const score = (v) => (v == null ? 'none' : v)
  return (
    <p className="rounded-2xl bg-raised px-4 py-3 text-[0.9375rem] text-ink-2">
      <span className="font-semibold text-ink">Forecast when you logged it:</span> {f.verdict} Paddle {score(f.paddle)}, Bite {score(f.bite)}{f.wind != null && `, wind ${Math.round(f.wind)} mph`}{f.gusts != null && `, gusts ${Math.round(f.gusts)} mph`}{f.air != null && `, air ${Math.round(f.air)}°`}. Scoring version {f.model}.
    </p>
  )
}

function Trip({ t, onEdit, onDelete }) {
  const [sure, setSure] = useState(false)
  return (
    <li className="card p-4">
      <h3 className="text-[1.0625rem] font-bold [overflow-wrap:anywhere]">{t.place || 'Unnamed place'}</h3>
      <p className="text-[0.9375rem] text-ink-2">{[niceDate(t.date), OUTCOMES[t.outcome], t.hours != null && `${t.hours} hr`, t.catches != null && `${t.catches} caught`].filter(Boolean).join(' · ')}</p>
      <details>
        <summary className="flex min-h-[44px] cursor-pointer items-center text-[0.9375rem] font-semibold text-teal-soft">Details<span className="sr-only"> for {t.place}, {niceDate(t.date)}</span></summary>
        <div className="space-y-2 text-[0.9375rem] [overflow-wrap:anywhere]">
          {t.forecast && <Forecast f={t.forecast} />}
          {[['Fishing for', t.species], ['Conditions', t.conditions], ['Difficulty', t.difficulty && DIFFICULTY[t.difficulty]], ['Forecast matched', t.match && MATCHES[t.match]], ['Notes', t.notes]].map(([k, v]) => v && <p key={k} className="whitespace-pre-wrap"><span className="text-ink-2">{k}:</span> {v}</p>)}
          {t.photos.length > 0 && <div className="grid grid-cols-2 gap-2">{t.photos.map((p, i) => <Photo key={i} blob={p} alt={`Photo ${i + 1} from ${t.place}`} className="w-full rounded-xl" />)}</div>}
          <div className="flex flex-wrap gap-2 pt-1">
            <button type="button" className="btn btn-quiet" onClick={onEdit}>Edit</button>
            {sure ? (
              <><button type="button" className="btn bg-poor text-navy" onClick={onDelete}>Delete for good</button><button type="button" className="btn btn-quiet" onClick={() => setSure(false)}>Keep it</button></>
            ) : (
              <button type="button" className="btn btn-quiet" onClick={() => setSure(true)}>Delete</button>
            )}
          </div>
        </div>
      </details>
    </li>
  )
}

/** My Trips. Everything here reads and writes this browser's own storage. It makes no network requests. */
export default function Journal({ draft, comfort, onComfort }) {
  const [trips, setTrips] = useState(null)
  const [editing, setEditing] = useState(null)
  const [message, setMessage] = useState(null)
  const [photos, setPhotos] = useState(true)
  const [backup, setBackup] = useState(null)
  const [wipe, setWipe] = useState(false)
  const heading = useRef(null)

  const reload = useCallback(async () => {
    try {
      setTrips(await listTrips())
    } catch (e) {
      setTrips([])
      setMessage({ bad: true, text: saveError(e) })
    }
  }, [])
  useEffect(() => {
    reload()
  }, [reload])

  const done = (text) => {
    setEditing(null)
    setBackup(null)
    setWipe(false)
    setMessage({ text })
    reload()
    heading.current?.focus()
  }
  const attempt = async (work, text) => {
    try {
      await work()
      done(text)
    } catch (e) {
      setMessage({ bad: true, text: saveError(e) })
    }
  }

  const download = async () => {
    const url = URL.createObjectURL(new Blob([await exportTrips(trips, { photos })], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `paddle-cast-trips-${new Date().toLocaleDateString('en-CA')}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10000)
    setMessage({ text: `Backup created with ${trips.length} ${trips.length === 1 ? 'trip' : 'trips'}${photos ? '' : ', without photos'}. Check that the file downloaded.` })
  }
  const choose = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      setBackup(readBackup(await file.text(), trips))
      setMessage(null)
    } catch (err) {
      setBackup(null)
      setMessage({ bad: true, text: err.message })
    }
  }

  const hint = useMemo(() => comfortHint(trips ?? []), [trips])
  return (
    <div>
      <h2 ref={heading} tabIndex={-1} className="pr-12 text-[1.625rem] font-bold leading-tight outline-none">My Trips</h2>
      <p className="mt-2 text-[0.9375rem] text-ink-2">Your trips stay in this browser on this device. VeraWeave does not receive or store your journal. Export a backup before clearing browser data or changing devices.</p>
      {message && <p role={message.bad ? 'alert' : 'status'} className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[0.9375rem] ${message.bad ? 'border-poor/50 bg-poor/10' : 'border-teal/40 bg-teal/10'}`}>{message.text}</p>}

      {editing ? (
        <Editor key={editing.id} start={editing} onCancel={() => setEditing(null)} onSaved={() => done('Trip saved on this device.')} />
      ) : (
        <>
          <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => { setMessage(null); setEditing(draft()) }}>Log a trip</button>
          {hint && comfort !== hint.to && (
            <p className="mt-3 rounded-2xl bg-raised px-4 py-3 text-[0.9375rem]">{hint.text} <button type="button" className="min-h-[44px] font-semibold text-teal-soft underline underline-offset-2" onClick={() => onComfort(hint.to)}>Use {COMFORT[hint.to].label}</button></p>
          )}
          {trips?.length === 0 && <p className="mt-5 text-[1rem] text-ink-2">No trips yet. Days you stayed home or turned back count too.</p>}
          {trips?.length > 0 && <ul className="mt-4 space-y-3">{trips.map((t) => <Trip key={t.id} t={t} onEdit={() => { setMessage(null); setEditing(t) }} onDelete={() => attempt(() => deleteTrip(t.id), 'Trip deleted.')} />)}</ul>}

          <section className="mt-6 border-t border-[var(--line)] pt-5" aria-labelledby="backup-h">
            <h3 id="backup-h" className="text-[1.125rem] font-bold">Backup</h3>
            <p className="mt-1 text-[0.9375rem] text-ink-2">Browsers sometimes clear saved data when space runs low or a site goes unused. We have no copy, so lost trips can't be restored without a backup. A backup file is not locked, and can show where you fish and your photos. Share it with care.</p>
            <label className="mt-3 flex min-h-[44px] items-center gap-3 text-[0.9375rem]"><input type="checkbox" className="h-5 w-5 accent-[#00B8D4]" checked={photos} onChange={(e) => setPhotos(e.target.checked)} />Include photos</label>
            <div className="mt-2 flex flex-wrap gap-2">
              <button type="button" className="btn btn-quiet" onClick={download} disabled={!trips?.length}>Export backup</button>
              <label className="btn btn-quiet cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-teal-soft">Import backup<input type="file" accept="application/json,.json" className="sr-only" onChange={choose} /></label>
            </div>
            {backup && (
              <div className="mt-3 rounded-2xl bg-raised px-4 py-3 text-[0.9375rem]" role="status">
                <p>{backup.trips.length} to add or update. {backup.skipped} already here. {backup.invalid > 0 && `${backup.invalid} couldn't be read.`}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {backup.trips.length > 0 && <button type="button" className="btn btn-primary" onClick={() => attempt(() => importTrips(backup.trips), 'Backup imported.')}>Import {backup.trips.length}</button>}
                  <button type="button" className="btn btn-quiet" onClick={() => setBackup(null)}>Close</button>
                </div>
              </div>
            )}
            {trips?.length > 0 && (
              <div className="mt-4">
                {wipe ? (
                  <div className="rounded-2xl border border-poor/50 px-4 py-3">
                    <p className="text-[0.9375rem]">Delete all {trips.length} trips and their photos? This can't be undone.</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button type="button" className="btn bg-poor text-navy" onClick={() => attempt(deleteAllTrips, 'All trips deleted.')}>Delete everything</button>
                      <button type="button" className="btn btn-quiet" onClick={() => setWipe(false)}>Keep them</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="min-h-[44px] text-[0.9375rem] font-semibold text-poor underline underline-offset-2" onClick={() => setWipe(true)}>Delete all trips</button>
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
