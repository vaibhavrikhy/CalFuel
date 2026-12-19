import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { dayPos, macroSplit } from '../lib/today'

const RADIUS = [116, 94, 76, 58]
const WIDTH = [18, 14, 14, 14]

export interface Ring {
  color: string
  ratio: number
  dim: boolean
}

export function Rings({ rings, shown, children }: { rings: Ring[]; shown: boolean; children: ReactNode }) {
  const a = (shown ? Math.min(1, rings[0].ratio) : 0) * 2 * Math.PI
  return (
    <div className="rings">
      <svg viewBox="0 0 260 260" aria-hidden="true">
        {rings.map((r, i) => (
          <circle key={`t${i}`} className="trk" cx="130" cy="130" r={RADIUS[i]} strokeWidth={WIDTH[i]} style={{ stroke: r.color }} />
        ))}
        {rings.map((r, i) => {
          const c = 2 * Math.PI * RADIUS[i]
          return (
            <circle key={i} className="val" cx="130" cy="130" r={RADIUS[i]} strokeWidth={WIDTH[i]} transform="rotate(-90 130 130)"
              style={{ stroke: r.color, strokeDasharray: c, strokeDashoffset: shown ? c * (1 - Math.min(1, r.ratio)) : c, opacity: r.dim ? 0.38 : 1, transitionDelay: `${i * 80}ms, 0ms` }} />
          )
        })}
        {shown && rings[0].ratio > 0.03 && <circle className="tip" cx={130 + RADIUS[0] * Math.sin(a)} cy={130 - RADIUS[0] * Math.cos(a)} r="5" />}
      </svg>
      <div className="mid">{children}</div>
    </div>
  )
}

export interface DayDot {
  id: string
  hour: number
  kcal: number
  drink: boolean
  label: string
}

export function DayLine({ dots, now, openId, onPick }: { dots: DayDot[]; now: number | null; openId: string | null; onPick: (id: string) => void }) {
  const at = (h: number) => `${dayPos(h) * 100}%`
  return (
    <>
      <div className="dayline">
        <div className="track" />
        {now !== null && (
          <>
            <div className="fill" style={{ width: at(now) }} />
            <div className="now" style={{ left: at(now) }} />
            <span className="now-l" style={{ left: at(now) }}>Now</span>
          </>
        )}
        {dots.map((d) => {
          const size = Math.round(12 + Math.min(d.kcal, 1200) / 45)
          return (
            <button key={d.id} className="dot" aria-label={d.label} aria-pressed={openId === d.id} style={{ left: at(d.hour) }} onClick={() => onPick(d.id)}>
              <i style={{ width: size, height: size, background: d.drink ? 'var(--grape)' : 'var(--accent)' }} />
            </button>
          )
        })}
      </div>
      <div className="dayline-l" aria-hidden="true"><span>6 AM</span><span>Noon</span><span>6 PM</span><span>Midnight</span></div>
    </>
  )
}

export function MacroDonut({ p, c, f }: { p: number; c: number; f: number }) {
  const len = 2 * Math.PI * 16
  const split = macroSplit(p, c, f)
  const colors = ['var(--mint)', 'var(--turmeric)', 'var(--chili)']
  const starts = split.map((_, i) => split.slice(0, i).reduce((a, b) => a + b, 0))
  return (
    <svg viewBox="0 0 44 44" aria-hidden="true">
      <circle cx="22" cy="22" r="16" fill="none" stroke="var(--rule)" strokeWidth="7" />
      {split.map((s, i) => (
        <circle key={i} cx="22" cy="22" r="16" fill="none" strokeWidth="7" transform="rotate(-90 22 22)"
          style={{ stroke: colors[i] }} strokeDasharray={`${s * len} ${len}`} strokeDashoffset={-starts[i] * len} />
      ))}
    </svg>
  )
}

function useTween(target: number, ms = 700) {
  const [value, setValue] = useState(0)
  const from = useRef(0)
  useEffect(() => {
    const start = Date.now()
    const begin = from.current
    let timer = 0
    const step = () => {
      const k = Math.min(1, (Date.now() - start) / ms)
      const v = begin + (target - begin) * (1 - (1 - k) ** 3)
      from.current = v
      setValue(v)
      if (k < 1) timer = window.setTimeout(step, 16)
    }
    step()
    return () => window.clearTimeout(timer)
  }, [target, ms])
  return value
}

export function WaterGlass({ ratio }: { ratio: number }) {
  const id = useId()
  const shape = 'M9 8h52l-6 84a6 6 0 0 1-6 6H21a6 6 0 0 1-6-6z'
  const level = useTween(Math.min(1, Math.max(0, ratio)))
  const top = 6 + 92 * (1 - level)
  return (
    <svg className="glass" viewBox="0 0 70 100" aria-hidden="true">
      <defs><clipPath id={id}><path d={shape} /></clipPath></defs>
      <g clipPath={`url(#${id})`}>
        <rect width="70" height="100" fill="var(--surface-2)" />
        {level > 0.005 && (
          <>
            <rect y={top} width="70" height={100 - top} fill="var(--water)" />
            <rect y={top} width="70" height="4" fill="#B5ECFF" />
          </>
        )}
      </g>
      <path d={shape} fill="none" stroke="#2A3550" strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  )
}

const SCALE = ['var(--sev-0)', 'var(--sev-1)', '#EFA75A', 'var(--sev-2)', '#EA6B55', 'var(--sev-3)']

export function SkinScale({ score }: { score: number }) {
  return (
    <div className="sev-scale" role="img" aria-label={`Score ${score} of 5`}>
      {SCALE.map((c, i) => <i key={i} className={i === score ? 'on' : undefined} style={{ background: c }} />)}
    </div>
  )
}

export interface WeekBar {
  date: string
  label: string
  kcal: number
}

export function WeekBars({ bars, goal, selected, shown, onPick }: { bars: WeekBar[]; goal: number; selected: string; shown: boolean; onPick: (date: string) => void }) {
  const max = Math.max(goal * 1.2, ...bars.map((b) => b.kcal), 1)
  const px = (k: number) => Math.round((72 * k) / max)
  return (
    <>
      <div className="wk">
        {goal > 0 && <div className="goal" style={{ bottom: px(goal) }}><span>goal</span></div>}
        {bars.map((b) => (
          <button key={b.date} aria-pressed={b.date === selected} aria-label={`${b.label}: ${Math.round(b.kcal)} kcal`} onClick={() => onPick(b.date)}>
            <i style={{ height: shown ? Math.max(4, px(b.kcal)) : 4 }} />
          </button>
        ))}
      </div>
      <div className="wk-l" aria-hidden="true">
        {bars.map((b) => <span key={b.date} className={b.date === selected ? 'on' : undefined}>{b.label}</span>)}
      </div>
    </>
  )
}
