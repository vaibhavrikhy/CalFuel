import { useState } from 'react'
import { GOALS, previewProfile, profileProblem, targetsFor, type Goal, type Profile } from '../lib/targets'
import { fmt } from '../lib/format'
import { answersProblem, cleanAnswers } from '../lib/features'
import { AboutYouQuestions } from '../components/AboutYouQuestions'

interface Props {
  onSave: (p: Profile) => Promise<void>
  onSignOut: () => void
}

export function Setup({ onSave, onSignOut }: Props) {
  const [f, setF] = useState({ name: '', age: '', sex: '', ft: '', inch: '', lb: '', activity: '', goal: '', notes: '' })
  const [answers, setAnswers] = useState<{ drinksAlcohol: boolean | null; tracksSkin: boolean | null }>({ drinksAlcohol: null, tracksSkin: null })
  const [status, setStatus] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k: keyof typeof f, v: string) => {
    setF((x) => ({ ...x, [k]: v }))
    setStatus('')
  }

  const draft: Profile = {
    displayName: f.name.trim(),
    age: f.age === '' ? NaN : +f.age,
    sex: f.sex as 'm' | 'f',
    heightIn: f.ft === '' ? NaN : (+f.ft || 0) * 12 + (+f.inch || 0),
    weightLb: f.lb === '' ? NaN : +f.lb,
    activity: f.activity === '' ? NaN : +f.activity,
    goal: f.goal as Goal,
    healthNotes: f.notes.trim(),
    customKcal: null,
    customProtein: null,
    customCarbs: null,
    customFat: null,
    ...answers,
  }
  const problem = profileProblem(draft) ?? answersProblem(draft)
  const t = profileProblem(draft) ? null : targetsFor(previewProfile(draft))

  return (
    <main className="gutter">
      <section className="col" id="v-setup">
        <div className="greet"><div><small>CalFuel</small><span className="h">Let's set you up</span></div></div>
        <p className="note-s" style={{ margin: 0 }}>
          This works out your daily calorie and protein targets. They are estimates, and you can change any of it later in Profile.
        </p>
        <div className="card">
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault()
              if (problem) return setStatus(problem)
              setSaving(true)
              onSave(cleanAnswers(draft)).catch((err: unknown) => setStatus(err instanceof Error ? err.message : 'Could not save.')).finally(() => setSaving(false))
            }}
          >
            <label htmlFor="uName" className="full">Your name
              <input id="uName" autoComplete="given-name" maxLength={40} value={f.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label htmlFor="uAge">Age<input id="uAge" type="number" inputMode="numeric" value={f.age} onChange={(e) => set('age', e.target.value)} /></label>
            <label htmlFor="uSex">Sex
              <select id="uSex" value={f.sex} onChange={(e) => set('sex', e.target.value)}>
                <option value="">Choose…</option>
                <option value="m">Male</option>
                <option value="f">Female</option>
              </select>
            </label>
            <label htmlFor="uFt">Height (ft)<input id="uFt" type="number" inputMode="numeric" value={f.ft} onChange={(e) => set('ft', e.target.value)} /></label>
            <label htmlFor="uIn">Height (in)<input id="uIn" type="number" inputMode="numeric" value={f.inch} onChange={(e) => set('inch', e.target.value)} /></label>
            <label htmlFor="uLb" className="full">Weight today (lb)<input id="uLb" type="number" step="0.1" inputMode="decimal" value={f.lb} onChange={(e) => set('lb', e.target.value)} /></label>
            <label htmlFor="uAct" className="full">Activity
              <select id="uAct" value={f.activity} onChange={(e) => set('activity', e.target.value)}>
                <option value="">Choose…</option>
                <option value="1.2">Mostly sitting</option>
                <option value="1.375">Light (1-3 workouts a week)</option>
                <option value="1.55">Moderate (3-5 a week)</option>
                <option value="1.725">Very active (6-7 a week)</option>
              </select>
            </label>
            <label htmlFor="uGoal" className="full">Goal
              <select id="uGoal" value={f.goal} onChange={(e) => set('goal', e.target.value)}>
                <option value="">Choose…</option>
                <option value="lose">Lose about 1 lb a week</option>
                <option value="lose_slow">Lose about 0.5 lb a week</option>
                <option value="maintain">Maintain weight</option>
                <option value="gain">Build muscle (lean gain)</option>
              </select>
            </label>
            <AboutYouQuestions age={draft.age} drinksAlcohol={answers.drinksAlcohol} tracksSkin={answers.tracksSkin}
              onChange={(k, v) => { setAnswers((a) => ({ ...a, [k]: v })); setStatus('') }} />
            <label htmlFor="uHealth" className="full">Health notes for your coach (optional)
              <textarea id="uHealth" rows={3} value={f.notes} placeholder="Conditions, medication, allergies, foods you avoid" onChange={(e) => set('notes', e.target.value)} />
            </label>
            <p className="note-s full" style={{ margin: 0 }}>
              Meal estimates and the coach use Google's Gemini free tier. Your meals, photos and these notes are sent to it, so leave the notes empty if you'd rather not share them.
            </p>
            {t && (
              <p className="note-s full" style={{ margin: 0 }} role="status">
                Your targets: {fmt(t.kcal)} kcal, {t.protein}g protein, {t.carbs}g carbs, {t.fat}g fat ({GOALS[draft.goal].name}).
              </p>
            )}
            <button type="submit" className="go full" disabled={saving}>{saving ? 'Saving…' : 'Save and start'}</button>
            <span className="note-s full" role="alert">{status}</span>
          </form>
        </div>
        <button className="pill danger" style={{ alignSelf: 'flex-start' }} onClick={onSignOut}>Log out</button>
      </section>
    </main>
  )
}
