import { localDate } from '../lib/dates'

interface Props {
  days: string[]
  vals: number[]
  target: number
  fill: (v: number) => string
  unit: 'kcal' | 'g'
  label: string
}

export function BarChart({ days, vals, target, fill, unit, label }: Props) {
  const W = 520, H = 180, pl = 36, pr = 6, pt = 12, pb = 26
  const max = Math.max(target * 1.3, ...vals)
  const ch = H - pt - pb
  const bw = (W - pl - pr) / days.length
  const y = (v: number) => pt + ch - (v / max) * ch
  const step = unit === 'g' ? (max > 200 ? 50 : 25) : max > 3000 ? 1000 : 500
  const today = localDate()
  const ticks: number[] = []
  for (let v = 0; v <= max; v += step) ticks.push(v)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={label}>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--rule)" />
          <text x={pl - 6} y={y(v) + 4} textAnchor="end">{unit === 'g' ? v : v ? `${v / 1000}k` : 0}</text>
        </g>
      ))}
      {days.map((d, i) => {
        const v = vals[i]
        const x = pl + i * bw + bw * 0.2
        const w = bw * 0.6
        const name = d === today ? 'Today' : new Date(`${d}T12:00`).toLocaleDateString(undefined, { weekday: 'short' })
        return (
          <g key={d}>
            <rect x={x} y={pt} width={w} height={ch} rx={10} fill="var(--surface-2)" />
            {v > 0 && (
              <rect x={x} y={y(v)} width={w} height={pt + ch - y(v)} rx={10} fill={fill(v)}>
                <title>{`${d}: ${Math.round(v)} ${unit}`}</title>
              </rect>
            )}
            <text x={x + w / 2} y={H - 7} textAnchor="middle" style={d === today ? { fill: 'var(--ink)', fontWeight: 700 } : undefined}>{name}</text>
          </g>
        )
      })}
      <line x1={pl} x2={W - pr} y1={y(target)} y2={y(target)} stroke="var(--ink)" strokeOpacity={0.55} strokeDasharray="5 5" strokeWidth={1.4} />
    </svg>
  )
}
