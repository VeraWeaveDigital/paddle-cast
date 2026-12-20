/** Paddle & Cast mark: a paddle and a fishing rod crossing to form a V, a nod to the VeraWeave V. */
export function Mark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#101B31" stroke="rgba(245,247,250,.14)" />
      <path d="M17 15 L32 49" stroke="#00B8D4" strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="14.2" cy="9.8" rx="4" ry="6.6" transform="rotate(-24 14.2 9.8)" fill="#00B8D4" />
      <path d="M49 11 L32 49" stroke="#4285F4" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M49 11 C 55 20, 54 30, 48.5 35.5" stroke="#F5F7FA" strokeWidth="1.4" fill="none" strokeLinecap="round" opacity=".85" />
      <circle cx="48.3" cy="37.2" r="1.7" fill="#F5F7FA" />
    </svg>
  )
}

export function VeraWeaveCredit() {
  return (
    <div className="flex items-center gap-4">
      <div className="shrink-0 rounded-2xl bg-white p-2.5 shadow-[0_6px_24px_rgba(0,0,0,.35)]">
        <img src="./veraweave-wordmark.png" alt="VeraWeave" width="56" height="64" className="block h-16 w-auto" loading="lazy" />
      </div>
      <div>
        <p className="font-display text-[15px] font-semibold text-ink">A VeraWeave product</p>
      </div>
    </div>
  )
}
