// The three answers, each with its own word, shape and color, so none of them relies on color.
export const TONES = {
  go: { word: 'Go', border: 'border-teal', text: 'text-teal-soft', chip: 'bg-teal text-navy' },
  caution: { word: 'Caution', border: 'border-fair', text: 'text-fair', chip: 'bg-fair text-navy' },
  stop: { word: 'Avoid', border: 'border-poor', text: 'text-poor', chip: 'bg-poor text-navy' },
  unknown: { word: "Can't say", border: 'border-ink-3', text: 'text-ink', chip: 'bg-ink-2 text-navy' },
}

const SHAPES = {
  go: <><circle cx="12" cy="12" r="9" /><path d="m8 12.3 2.8 2.7L16 9.5" /></>,
  caution: <><path d="M12 3.5 2.5 20h19Z" /><path d="M12 10v4.5M12 17.2v.1" /></>,
  stop: <><path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3Z" /><path d="m9 9 6 6M15 9l-6 6" /></>,
  unknown: <><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.7v.1" /></>,
}

export function ToneChip({ tone, big = false }) {
  const size = big ? 26 : 18
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full font-display font-bold leading-none ${TONES[tone].chip} ${big ? 'py-2 pl-2.5 pr-4 text-[1.375rem]' : 'py-1 pl-1.5 pr-2.5 text-[0.9375rem]'}`}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{SHAPES[tone]}</svg>
      {TONES[tone].word}
    </span>
  )
}
