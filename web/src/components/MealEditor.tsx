import { useState } from 'react'
import { editMeal } from '../lib/api'
import { localDateTimeAt } from '../lib/dates'
import { type Meal, SLOT_HOUR, slotOf } from '../lib/meals'
import { MealSlotPicker } from './MealSlots'

interface Props {
  meal: Meal
  onSaved: (message: string) => void
  onCancel: () => void
  drinks: boolean
}

const num = (s: string) => Math.max(0, parseFloat(s) || 0)
const str = (n: number | undefined) => (n ? String(Math.round(n * 10) / 10) : '')

export function MealEditor({ meal, onSaved, onCancel, drinks }: Props) {
  const [label, setLabel] = useState(meal.text)
  const [nums, setNums] = useState({ kcal: str(meal.kcal), p: str(meal.p), c: str(meal.c), f: str(meal.f), sugar: meal.sugar == null ? '' : String(meal.sugar), drinks: str(meal.alcohol) })
  const original = slotOf(meal)
  const [slot, setSlot] = useState(original)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    setBusy(true)
    setError('')
    try {
      await editMeal(meal.id, {
        eatenAt: slot === original ? meal.at : localDateTimeAt(meal.date, SLOT_HOUR[slot]),
        label: label.trim(),
        kcal: num(nums.kcal), protein: num(nums.p), carbs: num(nums.c), fat: num(nums.f),
        sugar: nums.sugar.trim() ? num(nums.sugar) : null, alcoholStd: num(nums.drinks),
      })
      onSaved('Meal updated')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save it.')
      setBusy(false)
    }
  }

  const field = (key: keyof typeof nums, text: string, full = false) => (
    <label className={full ? 'full' : undefined} htmlFor={`e-${meal.id}-${key}`}>
      {text}
      <input id={`e-${meal.id}-${key}`} type="number" inputMode="decimal" min="0" value={nums[key]} disabled={busy}
        onChange={(e) => setNums((n) => ({ ...n, [key]: e.target.value }))} />
    </label>
  )

  return (
    <div className="editor">
      <MealSlotPicker value={slot} onPick={setSlot} disabled={busy} />
      <div className="form">
        <label className="full" htmlFor={`e-${meal.id}-name`}>
          Name
          <input id={`e-${meal.id}-name`} type="text" maxLength={200} value={label} disabled={busy} onChange={(e) => setLabel(e.target.value)} />
        </label>
        {field('kcal', 'Calories (kcal)', true)}
        {field('p', 'Protein (g)')}
        {field('c', 'Carbs (g)')}
        {field('f', 'Fat (g)')}
        {field('sugar', 'Sugar (g)')}
        {(drinks || !!meal.alcohol) && field('drinks', 'Standard drinks', true)}
      </div>
      {error && <p className="status err" role="alert">{error}</p>}
      <div className="row">
        <button className="pill accent" disabled={busy || !label.trim()} onClick={() => void save()}>{busy ? 'Saving…' : 'Save'}</button>
        <button className="pill" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
