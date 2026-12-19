import { useEffect, useState } from 'react'
import type { SheetMode } from '../components/LogSheet'
import { Leaf, Next, Prev, Spark } from '../components/icons'
import { MealEditor } from '../components/MealEditor'
import { DayLine, MacroDonut, Rings, SkinScale, WeekBars } from '../components/TodayGraphics'
import { WaterCard } from '../components/WaterCard'
import { deleteMeal, deleteSkinNote, getWeek, type Day } from '../lib/api'
import { daysBack, localDate, shiftDate } from '../lib/dates'
import { fmt, round1, timeOf } from '../lib/format'
import { SLOTS, slotOf, sumMeals } from '../lib/meals'
import { SEVERITY } from '../lib/skin'
import type { Features } from '../lib/features'
import { hourOf } from '../lib/today'
import { showWater } from '../lib/water'
import { useLoad } from '../lib/useLoad'

interface Props {
  name: string
  day: Day | undefined
  error: string
  viewDate: string
  version: number
  onViewDate: (d: string) => void
  onLog: (mode?: SheetMode) => void
  onChanged: (message: string) => void
  show: Features
}

const METRICS = [
  { key: 'kcal', name: 'Calories', color: 'var(--accent)', unit: 'kcal' },
  { key: 'protein', name: 'Protein', color: 'var(--mint)', unit: 'g' },
  { key: 'carbs', name: 'Carbs', color: 'var(--turmeric)', unit: 'g' },
  { key: 'fat', name: 'Fat', color: 'var(--chili)', unit: 'g' },
] as const
type MetricKey = (typeof METRICS)[number]['key']

export function Today({ name, day, error, viewDate, version, onViewDate: setViewDate, onLog, onChanged, show }: Props) {
  const [openId, setOpenId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [removing, setRemoving] = useState('')
  const [metric, setMetric] = useState<MetricKey>('kcal')
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShown(true), 60)
    return () => window.clearTimeout(id)
  }, [])

  const today = localDate()
  const isToday = viewDate === today
  const week7 = daysBack(7)
  const week = useLoad(() => getWeek(week7[0]), [week7[0], version])

  const list = day?.meals ?? []
  const notes = show.skin ? day?.skinNotes ?? [] : []
  const t = day?.targets
  const totals = { kcal: day?.totals.kcal ?? 0, protein: day?.totals.protein ?? 0, carbs: day?.totals.carbs ?? 0, fat: day?.totals.fat ?? 0 }
  const now = new Date()
  const h = now.getHours()
  const hello = (isToday ? (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening') : 'Looking back') + (name ? `, ${name}` : '')
  const dateLabel = new Date(`${viewDate}T12:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
  const dayLabel = isToday ? 'Today' : viewDate === shiftDate(today, -1) ? 'Yesterday' : new Date(`${viewDate}T12:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const lastNote = [...list].reverse().find((m) => m.note)

  const sel = METRICS.find((m) => m.key === metric) ?? METRICS[0]
  const selLeft = t ? t[sel.key] - totals[sel.key] : 0
  const byTime = [...list].sort((a, b) => a.at.localeCompare(b.at))

  const pick = (id: string) => {
    const open = openId === id
    setOpenId(open ? null : id)
    setEditingId(null)
    if (!open) requestAnimationFrame(() => document.getElementById(`meal-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
  }

  const remove = async (kind: 'meal' | 'skin', id: string) => {
    setRemoving(id)
    try {
      await (kind === 'meal' ? deleteMeal(id) : deleteSkinNote(id))
      onChanged(kind === 'meal' ? 'Meal removed' : 'Note removed')
    } catch (e) {
      onChanged(e instanceof Error ? e.message : 'Could not remove it.')
    } finally {
      setRemoving('')
    }
  }

  return (
    <section className="col" id="v-today">
      <div className="greet2">
        <div className="greet-row">
          <small>{dateLabel}</small>
          <div className="daypill" aria-label="Choose day">
            <button aria-label="Previous day" onClick={() => setViewDate(shiftDate(viewDate, -1))}><Prev /></button>
            <span>{dayLabel}</span>
            <button aria-label="Next day" disabled={isToday} onClick={() => setViewDate(shiftDate(viewDate, 1))}><Next /></button>
          </div>
        </div>
        <h1 className="h">{hello}</h1>
      </div>

      {error && <p className="status err" role="alert">{error}</p>}

      <div className="panel">
        <Rings shown={shown} rings={METRICS.map((m) => ({ color: m.color, ratio: t && t[m.key] ? totals[m.key] / t[m.key] : 0, dim: m.key !== metric }))}>
          <b>{t ? fmt(Math.abs(selLeft)) : '–'}</b>
          <span style={{ color: selLeft < 0 ? 'var(--chili)' : sel.color }}>{sel.unit} {selLeft < 0 ? 'over' : 'left'}</span>
        </Rings>
        <div className="mchips">
          {METRICS.map((m) => (
            <button key={m.key} aria-pressed={m.key === metric} onClick={() => setMetric(m.key)} style={m.key === metric ? { borderColor: m.color } : undefined}>
              <span className="n"><i style={{ background: m.color }} />{m.name}</span>
              <b>{fmt(totals[m.key])}</b>
              <small>of {t ? fmt(t[m.key]) : '–'}{m.unit === 'g' ? 'g' : ''}</small>
            </button>
          ))}
        </div>
        <div className="stats">
          <div><small>Sugar</small><b>{day?.totals.sugar != null ? `${Math.round(day.totals.sugar)} g` : '–'}</b></div>
          {show.drinks
            ? <div><small>Drinks</small><b>{round1(day?.totals.alcoholStd ?? 0)}</b></div>
            : <div><small>Water</small><b>{day ? showWater(day.totals.waterMl, day.waterSettings.unit) : '–'}</b></div>}
          <div><small>Logged</small><b>{list.length}</b></div>
        </div>
      </div>

      {lastNote && (
        <div className="tip">
          <div className="ic"><Spark /></div>
          <div><small>Coach</small><p>{lastNote.note}</p></div>
        </div>
      )}

      {byTime.length > 0 && (
        <div className="card">
          <div className="card-hd">
            <div className="h">Your day</div>
            <span>{timeOf(byTime[0].at)}{byTime.length > 1 ? ` to ${timeOf(byTime[byTime.length - 1].at)}` : ''}</span>
          </div>
          <DayLine
            now={isToday ? now.getHours() + now.getMinutes() / 60 : null}
            openId={openId}
            onPick={pick}
            dots={byTime.map((m) => ({ id: m.id, hour: hourOf(m.at), kcal: m.kcal, drink: !!m.alcohol, label: `${slotOf(m)}, ${m.text}, ${fmt(m.kcal)} kcal` }))}
          />
        </div>
      )}

      {day && <WaterCard day={day} onChanged={onChanged} />}

      <div id="meals">
        {!day ? null : list.length === 0 && notes.length === 0 ? (
          <div className="empty">
            <div className="plate" />
            <div className="h">{isToday ? 'Your plate is empty' : 'Nothing logged this day'}</div>
            <p>Tap the camera to snap your meal, or just tell me what you ate.</p>
            <div className="chips">
              <button className="chip" onClick={() => onLog('meal')}>Log a meal</button>
              {show.drinks && <button className="chip" onClick={() => onLog('drink')}>Log a drink</button>}
              {show.skin && <button className="chip" onClick={() => onLog('skin')}>Skin note</button>}
            </div>
          </div>
        ) : (
          SLOTS.map((slot) => {
            const g = list.filter((m) => slotOf(m) === slot)
            if (!g.length) return null
            return (
              <div className="group" key={slot}>
                <div className="group-h"><span className="h">{slot}</span><span>{fmt(sumMeals(g).kcal)} kcal</span></div>
                {g.map((m) => {
                  const open = openId === m.id
                  return (
                    <div className={`meal${open ? ' open' : ''}`} id={`meal-${m.id}`} key={m.id} role="button" tabIndex={0} aria-expanded={open} onClick={() => {
                      setOpenId(open ? null : m.id)
                      setEditingId(null)
                    }}>
                      <div className="ph donut"><MacroDonut p={m.p} c={m.c} f={m.f} /></div>
                      <div className="mid">
                        <div className="nm">{m.text}</div>
                        <div className="tm">{timeOf(m.at)}</div>
                        <div className="dots">
                          <span><i style={{ background: 'var(--mint)' }} />{Math.round(m.p)}g</span>
                          <span><i style={{ background: 'var(--turmeric)' }} />{Math.round(m.c)}g</span>
                          <span><i style={{ background: 'var(--chili)' }} />{Math.round(m.f)}g</span>
                          {!!m.alcohol && <span><i style={{ background: 'var(--grape)' }} />{m.alcohol} drink{m.alcohol === 1 ? '' : 's'}</span>}
                        </div>
                      </div>
                      <div className="kc"><b>{fmt(m.kcal)}</b><small>kcal</small></div>
                      {open && editingId === m.id && (
                        <div className="detail" onClick={(e) => e.stopPropagation()}>
                          <MealEditor
                            drinks={show.drinks}
                            meal={m}
                            onCancel={() => setEditingId(null)}
                            onSaved={(msg) => {
                              setEditingId(null)
                              onChanged(msg)
                            }}
                          />
                        </div>
                      )}
                      {open && editingId !== m.id && (
                        <div className="detail" onClick={(e) => e.stopPropagation()}>
                          {m.items?.map((i, idx) => <div className="it" key={idx}><span>{i.name}</span><span>{fmt(i.kcal)} kcal</span></div>)}
                          <div className="it"><span>Sugar</span><span>{m.sugar == null ? 'not tracked' : `${round1(m.sugar)} g`}</span></div>
                          {m.assumptions && <div className="as">Assumed: {m.assumptions}</div>}
                          {m.note && <div className="nt">{m.note}</div>}
                          <div className="row">
                            <button className="pill" onClick={() => setEditingId(m.id)}>Edit</button>
                            <button className="pill danger" disabled={removing === m.id} onClick={() => void remove('meal', m.id)}>
                              {removing === m.id ? 'Removing…' : 'Remove'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })
        )}
        {notes.length > 0 && (
          <div className="group">
            <div className="group-h"><span className="h">Skin &amp; body</span><span>{notes.length} note{notes.length > 1 ? 's' : ''}</span></div>
            {notes.map((n) => {
              const v = n.severity === null ? null : SEVERITY[n.severity]
              const score = n.score ?? v?.score ?? null
              const detail = [n.text, n.tags.join(', ')].filter(Boolean).join(' · ')
              return (
                <div className="skin" key={n.id}>
                  <div className="badge" style={{ background: v ? v.color : 'var(--muted)' }}><Leaf /></div>
                  <div className="tx">
                    <b>{v ? v.name : 'Note'}{score !== null ? ` · ${score} of 5` : ''} · {timeOf(n.at)}</b>
                    {score !== null && <SkinScale score={score} />}
                    {detail && <span>{detail}</span>}
                  </div>
                  <button className="rm" disabled={removing === n.id} onClick={() => void remove('skin', n.id)}>Remove</button>
                </div>
              )
            })}
          </div>
        )}
        <button className="chip" style={{ alignSelf: 'center', marginTop: 12 }} onClick={() => onLog()}>+ Add</button>
      </div>

      {week.data && (
        <div className="card">
          <div className="card-hd">
            <div className="h">Last 7 days</div>
            <span>{week.data.avgKcal != null ? `avg ${fmt(week.data.avgKcal)} kcal` : ''}</span>
          </div>
          <WeekBars
            shown={shown}
            goal={week.data.targets?.kcal ?? 0}
            selected={viewDate}
            onPick={setViewDate}
            bars={week7.map((d) => ({
              date: d,
              label: d === today ? 'Today' : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'narrow' }),
              kcal: week.data?.days.find((x) => x.date === d)?.kcal ?? 0,
            }))}
          />
        </div>
      )}
    </section>
  )
}
