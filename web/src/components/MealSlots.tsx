import { SLOTS, type Slot } from '../lib/meals'

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)
const SLOT_ICON: Record<Slot, React.ReactNode> = {
  Breakfast: icon('M4 18h16M7 18a5 5 0 0 1 10 0M12 6V3M5.6 9.6 4.2 8.2M18.4 9.6l1.4-1.4M3 14h1.5M19.5 14H21'),
  Lunch: icon('M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'),
  Snacks: icon('M12 7c-1.5-1.6-4.5-1.8-6 .5-1.8 2.8-.6 8.2 2 10.8 1.3 1.3 2.6 1.4 4 .7 1.4.7 2.7.6 4-.7 2.6-2.6 3.8-8 2-10.8-1.5-2.3-4.5-2.1-6-.5zM12 7c0-2 1-3.5 3-4'),
  Dinner: icon('M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z'),
}

interface Props {
  value: Slot
  onPick: (s: Slot) => void
  disabled?: boolean
}

export function MealSlotPicker({ value, onPick, disabled }: Props) {
  return (
    <div className="meal-seg" role="group" aria-label="Which meal">
      {SLOTS.map((s) => (
        <button type="button" key={s} aria-pressed={value === s} onClick={() => onPick(s)} disabled={disabled}>
          {SLOT_ICON[s]}
          <span>{s}</span>
        </button>
      ))}
    </div>
  )
}
