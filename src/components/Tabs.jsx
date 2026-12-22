import { useRef } from 'react'

/** Tabs with the usual keys: arrows move and select, Home and End jump. Pair with `TabPanel`. */
export function Tabs({ id, label, tabs, value, onChange, className = '', tabClass }) {
  const box = useRef(null)
  const at = tabs.findIndex((t) => t.id === value)
  const onKeyDown = (e) => {
    const n = { ArrowRight: (at + 1) % tabs.length, ArrowLeft: (at - 1 + tabs.length) % tabs.length, Home: 0, End: tabs.length - 1 }[e.key]
    if (n === undefined) return
    e.preventDefault()
    onChange(tabs[n].id)
    box.current.children[n].focus()
  }
  return (
    <div ref={box} role="tablist" aria-label={label} className={className} onKeyDown={onKeyDown}>
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          id={`${id}-tab-${t.id}`}
          aria-controls={`${id}-panel`}
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          className={tabClass(t.id === value)}
          onClick={() => onChange(t.id)}
        >
          {t.content}
        </button>
      ))}
    </div>
  )
}

export const TabPanel = ({ id, value, children, ...rest }) => (
  <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${value}`} {...rest}>
    {children}
  </div>
)
