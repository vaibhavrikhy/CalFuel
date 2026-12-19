import { useEffect, useState } from 'react'
import { addMeal, addSkinNote, addWater, estimateMeal, getFrequent } from '../lib/api'
import { localDateTime, localDateTimeAt } from '../lib/dates'
import { type Meal, SLOT_HOUR, type Slot, slotOf } from '../lib/meals'
import { forUpload, thumbnail } from '../lib/photo'
import { SEVERITY, severityForScore, SKIN_TAGS, type SkinNote } from '../lib/skin'
import type { Features } from '../lib/features'
import { useLoad } from '../lib/useLoad'
import { QUICK_ADD, toMl, type WaterUnit } from '../lib/water'
import { Camera, Close, Drop, Leaf, Prev, Wine } from './icons'
import { MealSlotPicker } from './MealSlots'

export type SheetMode = 'meal' | 'drink' | 'skin'

interface Props {
  open: boolean
  initialMode?: SheetMode
  waterUnit: WaterUnit
  show: Features
  date: string
  onClose: () => void
  onSaved: (what: string) => void
}

const MAX_PHOTOS = 4
const SLOW_AFTER_MS = 25_000
const SLOW_ESTIMATE = 'Still working. The free AI is slow right now, so this can take up to 2 minutes. Keep the app open.'

const num = (s: string) => Math.max(0, parseFloat(s) || 0)

interface Photo {
  thumb: string
  upload: Blob
}

export function LogSheet({ open, initialMode, waterUnit, show, date, onClose, onSaved }: Props) {
  const allowed = (m?: SheetMode) => m === 'meal' || (m === 'drink' && show.drinks) || (m === 'skin' && show.skin)
  const [mode, setMode] = useState<SheetMode | null>(allowed(initialMode) ? initialMode! : null)
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<Photo[]>([])
  const [nums, setNums] = useState({ kcal: '', p: '', c: '', f: '', sugar: '', drinks: '' })
  const [sev, setSev] = useState<SkinNote['severity']>(null)
  const [score, setScore] = useState<SkinNote['score']>(null)
  const [tags, setTags] = useState<string[]>([])
  const [manualOpen, setManualOpen] = useState(false)
  const [slot, setSlot] = useState<Slot | null>(null)
  const autoSlot = slotOf({ at: localDateTime(date) } as Meal)
  const shownSlot = slot ?? autoSlot
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState({ text: '', err: false })
  const frequent = useLoad(getFrequent, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose, busy])

  const skin = mode === 'skin'
  const drink = mode === 'drink'
  const manual = num(nums.kcal) > 0
  const estimating = busy && !skin && !manual

  useEffect(() => {
    if (!estimating) return
    const t = setTimeout(() => setStatus({ text: SLOW_ESTIMATE, err: false }), SLOW_AFTER_MS)
    return () => clearTimeout(t)
  }, [estimating])
  const canSave = !busy
    && (skin ? sev !== null || score !== null || !!text.trim() || tags.length > 0 : !!text.trim() || photos.length > 0)

  const addPhotos = async (files: FileList | null) => {
    if (!files) return
    try {
      const picked = [...files].slice(0, MAX_PHOTOS - photos.length)
      const made = await Promise.all(picked.map(async (f) => ({ thumb: await thumbnail(f), upload: await forUpload(f) })))
      setPhotos((p) => [...p, ...made].slice(0, MAX_PHOTOS))
      setStatus({ text: '', err: false })
    } catch {
      setStatus({ text: "Couldn't read that photo. Try another one.", err: true })
    }
  }

  const logWater = async () => {
    const n = QUICK_ADD[waterUnit][0]
    setBusy(true)
    setStatus({ text: 'Saving…', err: false })
    try {
      await addWater(date, localDateTime(date), toMl(n, waterUnit))
      onSaved(`+${n} ${waterUnit} water`)
      onClose()
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : 'Something went wrong.', err: true })
    } finally {
      setBusy(false)
    }
  }

  const toggleTag = (tag: string) => setTags((t) => (t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag]))

  const save = async () => {
    const at = !skin && slot ? localDateTimeAt(date, SLOT_HOUR[slot]) : localDateTime(date)
    setBusy(true)
    setStatus({ text: skin || manual ? 'Saving…' : photos.length ? 'Reading your photo…' : 'Estimating…', err: false })
    try {
      if (skin) {
        await addSkinNote({ date, notedAt: at, severity: sev, score, text: text.trim(), tags })
        onSaved('Skin note saved')
      } else if (manual) {
        const typed = text.trim()
        await addMeal({
          date, eatenAt: at, label: typed.slice(0, 200) || 'Meal', rawText: typed,
          kcal: num(nums.kcal), protein: num(nums.p), carbs: num(nums.c), fat: num(nums.f),
          sugar: nums.sugar.trim() ? num(nums.sugar) : null, alcoholStd: num(nums.drinks),
        })
        onSaved('Meal logged')
      } else {
        const meal = await estimateMeal(date, at, text.trim(), photos.map((p) => p.upload))
        onSaved(`${meal.text}: ${Math.round(meal.kcal)} kcal`)
      }
      onClose()
    } catch (e) {
      setStatus({ text: e instanceof Error ? e.message : 'Something went wrong.', err: true })
    } finally {
      setBusy(false)
    }
  }

  const numField = (key: keyof typeof nums, label: string, full = false) => (
    <label className={full ? 'full' : undefined} htmlFor={`n-${key}`}>
      {label}
      <input id={`n-${key}`} type="number" inputMode="decimal" min="0" value={nums[key]} onChange={(e) => setNums((n) => ({ ...n, [key]: e.target.value }))} />
    </label>
  )

  return (
    <>
      <div className={`scrim${open ? ' on' : ''}`} onClick={() => !busy && onClose()} />
      <div className={`sheet gutter${open ? ' on' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheetTitle" aria-hidden={!open} inert={!open}>
        <div className="col">
          <div className="grab" />
          {mode === null ? (
            <>
              <div className="hd">
                <span className="h" id="sheetTitle">Log something</span>
                <button className="x" aria-label="Close" onClick={onClose} disabled={busy}><Close /></button>
              </div>
              <div className="tiles4">
                <button className="tile4 meal" onClick={() => setMode('meal')} disabled={busy}><Camera /><b>Meal</b><small>Photo or describe it</small></button>
                {show.drinks && <button className="tile4 drink" onClick={() => setMode('drink')} disabled={busy}><Wine /><b>Drink</b><small>Beer, wine, spirits</small></button>}
                {show.skin && <button className="tile4 skin" onClick={() => setMode('skin')} disabled={busy}><Leaf /><b>Skin note</b><small>How is it today?</small></button>}
                <button className="tile4 water" onClick={() => void logWater()} disabled={busy}><Drop /><b>Water</b><small>Adds a {QUICK_ADD[waterUnit][0]} {waterUnit} glass</small></button>
              </div>
              {frequent.data && frequent.data.length > 0 && (
                <>
                  <div className="lbl-s again-l">Log again</div>
                  <div className="again">
                    {frequent.data.map((r) => (
                      <button key={r.rawText} disabled={busy} onClick={() => { setMode('meal'); setText(r.rawText) }}>
                        <span>{r.label}</span>
                        <small>{r.count}×</small>
                      </button>
                    ))}
                  </div>
                </>
              )}
              <div className={`status${status.err ? ' err' : ''}`} role="status">{status.text}</div>
            </>
          ) : (
          <>
          <div className="hd">
            <div className="hd-l">
              <button className="x back" aria-label="Back" onClick={() => { setMode(null); setStatus({ text: '', err: false }) }} disabled={busy}><Prev /></button>
              <span className="h" id="sheetTitle">{skin ? 'Skin note' : drink ? 'Log a drink' : 'Log a meal'}</span>
            </div>
            <button className="x" aria-label="Close" onClick={onClose} disabled={busy}><Close /></button>
          </div>

          {skin ? (
            <>
              <div className="lbl-s">How is your skin right now?</div>
              <div className="sev">
                {SEVERITY.map((s, i) => (
                  <button
                    key={s.name}
                    aria-pressed={sev === i}
                    onClick={() => {
                      if (sev === i) {
                        setSev(null)
                        setScore(null)
                      }
                      else {
                        setSev(i as 0 | 1 | 2 | 3)
                        setScore(s.score)
                      }
                    }}
                  >
                    <i style={{ background: s.color }} />{s.name}
                  </button>
                ))}
              </div>
              <div className="lbl-s">Fine-tune (0 clear - 5 worst)</div>
              <div className="score">
                {([0, 1, 2, 3, 4, 5] as const).map((n) => (
                  <button
                    key={n}
                    aria-pressed={score === n}
                    onClick={() => {
                      if (score === n) {
                        setScore(null)
                        setSev(null)
                      }
                      else {
                        setScore(n)
                        setSev(severityForScore(n))
                      }
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="pick">
                <label className="cam">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13.5" r="3.5" /></svg>
                  Take photo
                  <input type="file" accept="image/*" capture="environment" aria-label="Take a photo" onChange={(e) => { void addPhotos(e.target.files); e.target.value = '' }} />
                </label>
                <label className="gal">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" /><path d="M21 16l-5-5-8 9" /></svg>
                  From gallery
                  <input type="file" accept="image/*" multiple aria-label="Choose photos" onChange={(e) => { void addPhotos(e.target.files); e.target.value = '' }} />
                </label>
                <button type="button" className="man" aria-pressed={manualOpen} onClick={() => setManualOpen((o) => !o)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                  Add manually
                </button>
              </div>
              <div className="tray">
                {photos.map((p, i) => (
                  <div className="thumb" key={i}>
                    <img src={p.thumb} alt="" />
                    <button aria-label="Remove photo" onClick={() => setPhotos((list) => list.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}
              </div>
              <MealSlotPicker value={shownSlot} onPick={(s) => setSlot(s === autoSlot ? null : s)} disabled={busy} />
            </>
          )}

          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={skin ? 'Where and how it feels, plus anything unusual: e.g. itchy inner elbows since morning, slept 5 hrs, tried a new body wash' : drink ? 'What did you drink? e.g. a pint of beer, a glass of wine, 2 shots of whisky' : 'What did you eat? Add amounts if you know them.'}
          />

          {skin ? (
            <div className="chips">
              {SKIN_TAGS.map((t) => (
                <button key={t.tag} className="chip" aria-pressed={tags.includes(t.tag)} onClick={() => toggleTag(t.tag)}>{t.label}</button>
              ))}
            </div>
          ) : (
            <>
              {!drink && frequent.data && frequent.data.length > 0 && (
                <div className="chips">
                  <div className="lbl-s" style={{ width: '100%', margin: '0 0 2px' }}>Log again</div>
                  {frequent.data.map((r) => (
                    <button key={r.rawText} className="chip" onClick={() => setText(r.rawText)}>
                      {r.label.length > 28 ? `${r.label.slice(0, 27)}…` : r.label}
                    </button>
                  ))}
                </div>
              )}
              {manualOpen && (
                <>
                  <div className="lbl-s" style={{ margin: 0 }}>Enter the numbers yourself (skips the AI)</div>
                  <div className="form">
                    {numField('kcal', 'Calories (kcal)', true)}
                    {numField('p', 'Protein (g)')}
                    {numField('c', 'Carbs (g)')}
                    {numField('f', 'Fat (g)')}
                    {numField('sugar', 'Sugar (g)')}
                    {(show.drinks || drink) && numField('drinks', 'Standard drinks', true)}
                  </div>
                </>
              )}
            </>
          )}

          <button className="go" disabled={!canSave} onClick={() => void save()}>
            {busy ? 'Working…' : skin ? 'Save note' : manual ? (drink ? 'Log drink' : 'Log meal') : photos.length && !text.trim() ? 'Estimate from photo' : 'Estimate and log'}
          </button>
          <div className={`status${status.err ? ' err' : ''}`} role="status">{status.text}</div>
          </>
          )}
        </div>
      </div>
    </>
  )
}
