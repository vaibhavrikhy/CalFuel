import { useState } from 'react'
import { addWater, deleteWater, type Day } from '../lib/api'
import { localDateTime } from '../lib/dates'
import { glassesToGo } from '../lib/today'
import { DEFAULT_TARGET_ML, QUICK_ADD, showWater, toMl } from '../lib/water'
import { WaterGlass } from './TodayGraphics'

interface Props {
  day: Day
  onChanged: (message: string) => void
}

export function WaterCard({ day, onChanged }: Props) {
  const [busy, setBusy] = useState(false)
  const { unit, targetMl } = day.waterSettings
  const total = day.totals.waterMl
  const last = day.water.at(-1)
  const goal = targetMl ?? DEFAULT_TARGET_ML
  const toGo = glassesToGo(total, goal, toMl(QUICK_ADD[unit][0], unit))

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await work()
      onChanged(done)
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Could not save it.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="card water">
      <div role="progressbar" aria-label="Water today" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.round(total)}>
        <WaterGlass ratio={total / goal} />
      </div>
      <div className="water-body">
        <div className="water-hd">
          <div className="h">Water</div>
          {last && (
            <button className="undo" disabled={busy} onClick={() => void run(() => deleteWater(last.id), 'Last water removed')}>Undo</button>
          )}
        </div>
        <div className="water-amt">
          <b>{showWater(total, unit)}</b>
          <span> of {showWater(goal, unit)}{targetMl ? '' : ' suggested'}</span>
        </div>
        <p className="water-go">
          {toGo ? `${toGo} more glass${toGo > 1 ? 'es' : ''} to go` : 'Target reached'}
          {!targetMl && <><br />Set your own target in Profile.</>}
        </p>
        <div className="water-add">
          {QUICK_ADD[unit].map((n) => (
            <button key={n} className="chip" disabled={busy} aria-label={`Add ${n} ${unit}`}
              onClick={() => void run(() => addWater(day.date, localDateTime(day.date), toMl(n, unit)), `+${n} ${unit} water`)}>
              +{n}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
