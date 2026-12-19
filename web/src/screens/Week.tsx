import { useState } from 'react'
import { BarChart } from '../components/BarChart'
import { Next } from '../components/icons'
import { getWeek } from '../lib/api'
import type { Features } from '../lib/features'
import { daysBack, localDate } from '../lib/dates'
import { fmt, round1 } from '../lib/format'
import { SEVERITY, severityForScore } from '../lib/skin'
import { useLoad } from '../lib/useLoad'
import { Flares } from './Flares'

export function Week({ version, show }: { version: number; show: Features }) {
  const [flares, setFlares] = useState(false)
  const today = localDate()
  const days = daysBack(7)
  const { data: w, error } = useLoad(() => getWeek(days[0]), [days[0], version])
  const kcal = days.map((d) => w?.days.find((x) => x.date === d)?.kcal ?? 0)
  const protein = days.map((d) => w?.days.find((x) => x.date === d)?.protein ?? 0)
  const sugar = days.map((d) => w?.days.find((x) => x.date === d)?.sugar ?? null)
  const alc = days.map((d) => w?.days.find((x) => x.date === d)?.alcoholStd ?? 0)
  const skin = days.map((d) => w?.days.find((x) => x.date === d)?.maxScore ?? null)
  const alcTotal = round1(w?.totalAlcoholStd ?? 0)
  const t = w?.targets
  const dayLabel = (d: string) => (d === today ? 'Today' : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'narrow' }))

  if (flares && show.skin) return <Flares onBack={() => setFlares(false)} />

  return (
    <section className="col" id="v-week">
      <div className="greet"><div><small>Last 7 days</small><span className="h">Your week</span></div></div>
      {error && <p className="status err" role="alert">{error}</p>}

      <div className="tiles">
        <div className="tile"><b>{w?.avgKcal != null ? fmt(w.avgKcal) : '–'}</b><span>avg kcal a day</span></div>
        <div className="tile"><b>{w?.avgProtein != null ? `${Math.round(w.avgProtein)}g` : '–'}</b><span>avg protein</span></div>
        <div className="tile"><b>{w?.daysOnGoal ?? 0}/7</b><span>days on goal</span></div>
      </div>

      {show.drinks && <div className="card">
        <div className="h">Alcohol</div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <b style={{ fontFamily: 'var(--display)', fontWeight: 800, fontSize: 34, letterSpacing: '-.02em', lineHeight: 1 }}>{alcTotal}</b>
          <span style={{ color: 'var(--muted)', fontSize: 13.5 }}>{alcTotal === 1 ? 'standard drink' : 'standard drinks'} in the last 7 days</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 6, marginTop: 14 }}>
          {days.map((d, i) => (
            <div key={d} style={{ textAlign: 'center', minWidth: 0 }}>
              <div
                style={{
                  height: 34, borderRadius: 10, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: 13,
                  background: alc[i] ? `color-mix(in srgb,var(--grape) ${Math.min(85, 25 + alc[i] * 12)}%,var(--surface-2))` : 'var(--surface-2)',
                  color: alc[i] >= 3 ? '#fff' : 'var(--ink)',
                }}
              >
                {alc[i] ? round1(alc[i]) : '–'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{dayLabel(d)}</div>
            </div>
          ))}
        </div>
        <p className="note-s" style={{ margin: '12px 0 0' }}>
          {alcTotal
            ? `About ${fmt(w?.totalDrinkingKcal ?? 0)} kcal came from drinking sessions this week (drinks plus anything logged with them). One standard drink is 10 g of alcohol, like a 30 ml shot of spirits or a small beer.`
            : 'Log drinks like any meal, e.g. "a glass of wine" or "2 pints of beer".'}
        </p>
      </div>}

      {show.skin && <div className="card">
        <div className="h">Skin</div>
        <div className="week-strip" role="img" aria-label="Worst skin score each day, out of 5">
          {days.map((d, i) => {
            const s = skin[i]
            const style = s == null ? undefined : {
              background: `color-mix(in srgb,${SEVERITY[severityForScore(s)].color} 70%,var(--surface-2))`,
              color: s >= 3 ? '#fff' : 'var(--ink)',
            }
            return (
              <div key={d}>
                <div className="cell" style={style}>
                  {s ?? '–'}
                </div>
                <small>{dayLabel(d)}</small>
              </div>
            )
          })}
        </div>
        <p className="note-s" style={{ margin: '12px 0 0' }}>Worst skin note each day, out of 5. A 3 or more counts as a flare.</p>
        <button className="row-link" onClick={() => setFlares(true)}>
          <span><b>Flare patterns</b><small>What came before your flares</small></span>
          <Next />
        </button>
      </div>}

      <div className="card">
        <div className="h">Sugar</div>
        <div className="week-strip" role="img" aria-label="Grams of sugar each day">
          {days.map((d, i) => (
            <div key={d}>
              <div className="cell">{sugar[i] == null ? '–' : Math.round(sugar[i])}</div>
              <small>{dayLabel(d)}</small>
            </div>
          ))}
        </div>
        <p className="note-s" style={{ margin: '12px 0 0' }}>
          {w?.avgSugar != null
            ? `About ${Math.round(w.avgSugar)} g of sugar a day, natural and added, on days it was tracked. A dash means no sugar figure that day.`
            : 'Sugar shows up here for meals logged from now on.'}
        </p>
      </div>

      <div className="card">
        <div className="h">Calories</div>
        {t && <BarChart days={days} vals={kcal} target={t.kcal} unit="kcal" label="Calories per day" fill={(v) => (v > t.kcal * 1.05 ? 'url(#gOver)' : 'url(#gBar)')} />}
        <div className="legend">
          <span><i className="sw" style={{ background: 'var(--bar-b)' }} />On goal</span>
          <span><i className="sw" style={{ background: 'var(--over)' }} />Over</span>
          <span>Dashed line: your goal</span>
        </div>
      </div>

      <div className="card">
        <div className="h">Protein</div>
        {t && <BarChart days={days} vals={protein} target={t.protein} unit="g" label="Protein per day" fill={() => 'url(#gProt)'} />}
      </div>
    </section>
  )
}
