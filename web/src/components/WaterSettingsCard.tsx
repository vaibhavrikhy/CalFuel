import { useState } from 'react'
import { putWaterSettings, type WaterSettings } from '../lib/api'
import { pushSupport, turnOffPush, turnOnPush } from '../lib/push'
import { fromMl, toMl, type WaterUnit } from '../lib/water'

interface Props {
  settings: WaterSettings
  onSaved: (message: string) => void
}

const phoneTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
const hourName = (h: number) => (h === 0 || h === 24 ? 'Midnight' : h === 12 ? 'Noon' : h < 12 ? `${h} AM` : `${h - 12} PM`)
const EVERY = [60, 90, 120, 180, 240]
const everyName = (m: number) => (m === 60 ? 'Every hour' : `Every ${m / 60} hours`)

export function WaterSettingsCard({ settings, onSaved }: Props) {
  const [unit, setUnit] = useState<WaterUnit>(settings.unit)
  const shown = (u: WaterUnit) => (settings.targetMl ? String(Math.round(fromMl(settings.targetMl, u))) : '')
  const [target, setTarget] = useState(shown(settings.unit))
  const [typed, setTyped] = useState(false)
  const [remind, setRemind] = useState(settings.remind)
  const [from, setFrom] = useState(settings.remindFrom)
  const [to, setTo] = useState(settings.remindTo)
  const [every, setEvery] = useState(settings.remindEveryMin)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const support = pushSupport()

  const switchUnit = (next: WaterUnit) => {
    if (next === unit) return
    const n = parseFloat(target)
    if (!typed) setTarget(shown(next))
    else if (n > 0) setTarget(String(Math.round(fromMl(toMl(n, unit), next))))
    setUnit(next)
    setStatus('')
  }

  const save = async (remindNow = remind, before?: () => Promise<void>) => {
    const n = parseFloat(target)
    setBusy(true)
    setStatus('')
    try {
      await before?.()
      await putWaterSettings({
        unit,
        targetMl: !typed ? settings.targetMl : n > 0 ? Math.round(toMl(n, unit)) : null,
        remind: remindNow,
        remindFrom: from,
        remindTo: to,
        remindEveryMin: every,
        timeZone: phoneTimeZone(),
      })
      onSaved(remindNow && !settings.remind ? 'Water reminders on' : !remindNow && settings.remind ? 'Water reminders off' : 'Water settings saved')
    } catch (e) {
      setRemind(settings.remind)
      setStatus(e instanceof Error ? e.message : 'Could not save.')
      setBusy(false)
    }
  }

  const toggle = (on: boolean) => {
    if (on && support !== 'ok') {
      setStatus(support === 'needs-home-screen'
        ? 'To get reminders on iPhone, open CalFuel from its Home Screen icon (in Safari: Share, then Add to Home Screen) and turn this on there.'
        : "This browser can't show notifications.")
      return
    }
    setRemind(on)
    void save(on, on ? turnOnPush : turnOffPush)
  }

  return (
    <div className="card">
      <div className="h">Water</div>
      <form className="form" onSubmit={(e) => { e.preventDefault(); void save() }}>
        <div className="seg full" style={{ gridTemplateColumns: 'repeat(2,minmax(0,1fr))' }} role="group" aria-label="Water unit">
          <button type="button" aria-pressed={unit === 'ml'} onClick={() => switchUnit('ml')}>Millilitres (ml)</button>
          <button type="button" aria-pressed={unit === 'oz'} onClick={() => switchUnit('oz')}>Ounces (oz)</button>
        </div>
        <label htmlFor="wTarget" className="full">Daily target ({unit})
          <input id="wTarget" type="number" inputMode="numeric" min="0" placeholder={unit === 'ml' ? 'e.g. 2500' : 'e.g. 85'}
            value={target} onChange={(e) => { setTarget(e.target.value); setTyped(true); setStatus('') }} />
        </label>

        <label className="switch full" htmlFor="wRemind">
          <span><b>Reminders</b><small>A nudge when you haven&apos;t logged water for a while</small></span>
          <input id="wRemind" type="checkbox" role="switch" checked={remind} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        </label>
        {remind && (
          <>
            <label htmlFor="wFrom">From
              <select id="wFrom" value={from} onChange={(e) => setFrom(+e.target.value)}>
                {Array.from({ length: 24 }, (_, h) => h).filter((h) => h < to).map((h) => <option key={h} value={h}>{hourName(h)}</option>)}
              </select>
            </label>
            <label htmlFor="wTo">Until
              <select id="wTo" value={to} onChange={(e) => setTo(+e.target.value)}>
                {Array.from({ length: 24 }, (_, h) => h + 1).filter((h) => h > from).map((h) => <option key={h} value={h}>{hourName(h)}</option>)}
              </select>
            </label>
            <label htmlFor="wEvery" className="full">How often
              <select id="wEvery" value={every} onChange={(e) => setEvery(+e.target.value)}>
                {EVERY.map((m) => <option key={m} value={m}>{everyName(m)}</option>)}
              </select>
            </label>
            <span className="note-s full">Only when you haven&apos;t logged water in that time, and never once you reach your target.</span>
          </>
        )}

        <button type="submit" className="go full" disabled={busy}>{busy ? 'Saving…' : 'Save water'}</button>
        {status && <span className="note-s full" role="status">{status}</span>}
      </form>
    </div>
  )
}
