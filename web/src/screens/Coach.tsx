import { useEffect, useRef, useState } from 'react'
import { askCoach, flareAnalysis, type ChatTurn } from '../lib/api'
import { localDate, localDateTime } from '../lib/dates'
import type { Features } from '../lib/features'

const greeting = (name: string): ChatTurn => ({
  role: 'assistant',
  content: `${name ? `Hi ${name}!` : 'Hi!'} I can see everything you log. Ask me how your day is going, what to eat next, or for a review of your week.`,
})

const FLARE = '__flare__'

type Prompt = { q: string; label: string; only?: 'drinks' | 'skin' }

const PROMPTS: Prompt[] = [
  { q: 'How am I doing today?', label: 'How am I doing today?' },
  { q: 'What should I eat next? Give me 2-3 options.', label: 'What should I eat next?' },
  { q: 'Review my last 7 days and give me one habit to focus on.', label: 'Review my week' },
  { q: 'How is my drinking affecting my calories and weight loss this week?', label: 'Alcohol and me', only: 'drinks' },
  { q: FLARE, label: 'What triggered my flare?', only: 'skin' },
  { q: 'Suggest a high-protein dinner that fits what I have left, based on the kind of food I usually eat.', label: 'High-protein dinner idea' },
]

export function Coach({ name, show }: { name: string; show: Features }) {
  const [intro] = useState(() => greeting(name))
  const [chat, setChat] = useState<ChatTurn[]>([intro])
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [chat])

  const setLast = (content: string) => setChat((c) => [...c.slice(0, -1), { role: 'assistant', content }])

  const ask = async (text: string) => {
    const question = text.trim()
    if (!question || busy) return
    const history = chat.filter((t) => t !== intro)
    const shown = question === FLARE ? 'What triggered my flare?' : question
    setChat((c) => [...c, { role: 'user', content: shown }, { role: 'assistant', content: 'Thinking…' }])
    setBusy(true)
    try {
      if (question === FLARE) {
        const a = await flareAnalysis(localDate())
        setLast(a.summary)
      } else {
        const answer = await askCoach(question, history, localDate(), localDateTime(localDate()), setLast)
        if (!answer.trim()) setLast("I couldn't answer that right now. Try again in a moment.")
      }
    } catch (e) {
      setLast(e instanceof Error ? e.message : "I couldn't answer right now. Try again in a moment.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <section className="col" id="v-coach">
        <div className="coach-hd">
          <div className="avatar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /></svg>
          </div>
          <div>
            <span className="h" style={{ fontSize: 22 }}>Your coach</span>
            <small>Knows everything you've logged</small>
          </div>
        </div>
        <div className="chat" aria-live="polite">
          {chat.map((m, i) => <div key={i} className={`bub ${m.role === 'user' ? 'me' : 'ai'}`}>{m.content}</div>)}
        </div>
        <div className="chips" style={{ justifyContent: 'flex-start' }}>
          {PROMPTS.filter((p) => !p.only || show[p.only]).map((p) => <button key={p.label} className="chip" disabled={busy} onClick={() => void ask(p.only === 'drinks' && show.skin ? p.q.replace('and weight loss', 'weight loss and skin') : p.q)}>{p.label}</button>)}
        </div>
        <div ref={endRef} />
      </section>

      <div className="ask gutter">
        <div className="col">
          <form onSubmit={(e) => { e.preventDefault(); void ask(q); setQ('') }}>
            <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask your coach anything" autoComplete="off" maxLength={1000} />
            <button aria-label="Ask" disabled={busy}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
            </button>
          </form>
        </div>
      </div>
    </>
  )
}
