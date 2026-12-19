import { useEffect, useState } from 'react'
import { Prev } from '../components/icons'
import { flareAnalysis } from '../lib/api'
import { localDate } from '../lib/dates'
import { MIN_FLARES, flaresStillNeeded, suspectView } from '../lib/flare'
import { useLoad } from '../lib/useLoad'

export function Flares({ onBack }: { onBack: () => void }) {
  const [run, setRun] = useState(0)
  const { data: a, error, loading } = useLoad(() => flareAnalysis(localDate()), [run])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const again = (
    <div className="chips">
      <button className="chip" disabled={loading} onClick={() => setRun((r) => r + 1)}>{loading ? 'Checking…' : 'Check again'}</button>
    </div>
  )

  return (
    <section className="col" id="v-flares">
      <div className="greet">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button className="x back" aria-label="Back to Week" onClick={onBack}><Prev /></button>
          <div><small>Last 180 days</small><span className="h">Flare patterns</span></div>
        </div>
      </div>

      {loading && !a && (
        <div className="card" aria-busy="true">
          <p className="note-s" style={{ margin: 0 }}>Looking at what you logged before each flare…</p>
          <div className="shimmer" />
          <div className="shimmer" style={{ width: '50%' }} />
        </div>
      )}

      {error && !loading && (
        <>
          <p className="status err" role="alert">{error}</p>
          {again}
        </>
      )}

      {a && (
        <>
          <div className="tiles">
            <div className="tile"><b>{a.flareCount}</b><span>{a.flareCount === 1 ? 'flare' : 'flares'}</span></div>
            <div className="tile"><b>{a.calmCount}</b><span>calm {a.calmCount === 1 ? 'day' : 'days'}</span></div>
            <div className="tile"><b>{a.enoughData ? a.suspects.length : '–'}</b><span>{a.suspects.length === 1 ? 'suspect' : 'suspects'}</span></div>
          </div>

          {!a.enoughData && (
            <div className="card">
              <div className="h">Not enough data yet</div>
              <div className="flare-dots" aria-label={`${a.flareCount} of ${MIN_FLARES} flares logged`}>
                {Array.from({ length: MIN_FLARES }, (_, i) => <i key={i} className={i < a.flareCount ? 'on' : ''} />)}
              </div>
              <p style={{ margin: '10px 0 0' }}>
                {a.flareCount} of about {MIN_FLARES} flares logged. {flaresStillNeeded(a.flareCount) === 1 ? '1 more' : `${flaresStillNeeded(a.flareCount)} more`} and patterns can start to show.
              </p>
              <p className="note-s" style={{ margin: '8px 0 0' }}>
                Keep logging meals and drinks, and add a skin note on good days too. Tags like Poor sleep or Stressed get compared as well.
              </p>
            </div>
          )}

          {a.enoughData && a.suspects.length === 0 && (
            <div className="card">
              <div className="h">Nothing stands out yet</div>
              <p style={{ margin: 0 }}>No food, drink or tag shows up clearly more often before flares than on calm days. That's useful to know too. Keep logging.</p>
            </div>
          )}

          {a.suspects.map((s, i) => {
            const v = suspectView(s, a.flareCount)
            return (
              <div className="card sus" key={`${s.kind}-${s.factor}`}>
                <div className="sus-hd">
                  <span className="rank">{i + 1}</span>
                  <div style={{ minWidth: 0 }}>
                    <b>{v.name}</b>
                    <small>{v.kind} · {v.before}</small>
                  </div>
                  <span className={`conf ${s.confidence}`}>{v.confidence}</span>
                </div>
                <div className="cmp" role="img" aria-label={`Before ${v.beforePct}% of flares and ${v.calmPct}% of calm days`}>
                  <span>Before flares</span>
                  <div className="track"><i style={{ width: `${v.beforePct}%`, background: 'var(--sev-2)' }} /></div>
                  <em>{v.beforePct}%</em>
                  <span>Calm days</span>
                  <div className="track"><i style={{ width: `${v.calmPct}%`, background: 'var(--sev-0)' }} /></div>
                  <em>{v.calmPct}%</em>
                </div>
                <p className="note-s" style={{ margin: '10px 0 0' }}>{v.ratio}</p>
              </div>
            )
          })}

          {a.enoughData && a.suspects.length > 0 && (
            <div className="card">
              <div className="h">In plain words</div>
              <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{a.summary}</p>
            </div>
          )}

          <div className="card">
            <div className="h">How this works</div>
            <p className="note-s" style={{ margin: 0 }}>
              A flare is a skin note of 3/5 or worse, and notes within a day of each other count as one. For each flare,
              it looks at what you logged 6 to 72 hours before, and compares that with calm days at least 3 days from any
              flare. Worse flares count for more when ranking.
            </p>
            <p className="note-s" style={{ margin: '8px 0 0' }}>
              <b>This is a pattern, not proof.</b> Don't cut out whole food groups because of it. An allergist or your
              dermatologist can test a suspected food.
            </p>
          </div>

          {again}
        </>
      )}
    </section>
  )
}
