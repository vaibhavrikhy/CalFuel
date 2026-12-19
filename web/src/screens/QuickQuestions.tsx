import { useState } from 'react'
import { AboutYouQuestions } from '../components/AboutYouQuestions'
import { answersProblem, cleanAnswers } from '../lib/features'
import type { Profile } from '../lib/targets'

interface Props {
  profile: Profile
  onSave: (p: Profile) => Promise<void>
}

export function QuickQuestions({ profile, onSave }: Props) {
  const [p, setP] = useState(profile)
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const problem = answersProblem(p)

  return (
    <main className="gutter">
      <section className="col" id="v-quick">
        <div className="greet"><div><small>CalFuel</small><span className="h">Two quick questions</span></div></div>
        <p className="note-s" style={{ margin: 0 }}>
          Your answers decide what the app shows you. You can change them any time in Profile.
        </p>
        <div className="card">
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (problem) return setStatus(problem)
              setSaving(true)
              onSave(cleanAnswers(p)).catch((err: unknown) => setStatus(err instanceof Error ? err.message : 'Could not save.')).finally(() => setSaving(false))
            }}
          >
            <AboutYouQuestions age={p.age} drinksAlcohol={p.drinksAlcohol} tracksSkin={p.tracksSkin}
              onChange={(k, v) => { setP((x) => ({ ...x, [k]: v })); setStatus('') }} />
            <button type="submit" className="go full" disabled={saving}>{saving ? 'Saving…' : 'Continue'}</button>
            <span className="note-s full" role="alert">{status}</span>
          </form>
        </div>
      </section>
    </main>
  )
}
