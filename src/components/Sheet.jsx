import { useEffect, useRef } from 'react'
import { Close } from './icons.jsx'

/** A dialog that keeps focus inside, closes on Escape, and returns focus to whatever opened it. */
export function Sheet({ label, onClose, children, wide = false }) {
  const ref = useRef(null)
  useEffect(() => {
    const opener = document.activeElement
    const el = ref.current
    const overflow = document.body.style.overflow
    el.showModal()
    el.firstElementChild.focus({ preventScroll: true }) // start at the top, not on the close button
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = overflow
      if (opener?.isConnected && opener !== document.body) opener.focus()
      else document.getElementById('decision')?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={`sheet ${wide ? 'sheet-wide' : ''}`}
      onCancel={(e) => {
        if (e.target !== ref.current) return // a file picker inside also sends "cancel"
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => e.target === ref.current && onClose()}
    >
      <div tabIndex={-1} className="relative p-5 outline-none pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <button type="button" className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-raised text-ink hover:bg-[#1E2E50]" onClick={onClose} aria-label="Close">
          <Close />
        </button>
        {children}
      </div>
    </dialog>
  )
}
