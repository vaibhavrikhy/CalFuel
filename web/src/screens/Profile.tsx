import { useState } from 'react'
import { AboutYouQuestions } from '../components/AboutYouQuestions'
import { ChangePasswordCard } from '../components/ChangePasswordCard'
import { answersProblem, cleanAnswers } from '../lib/features'
import { WaterSettingsCard } from '../components/WaterSettingsCard'
import type { WaterSettings } from '../lib/api'
import { fmt } from '../lib/format'
import { calculatedTargets, GOALS, previewProfile, profileProblem, targetsFor, type Goal, type Profile as ProfileData } from '../lib/targets'


interface Form {
  name: string
  age: string
  sex: 'm' | 'f'
  ft: string
  inch: string
  lb: string
  activity: string
  goal: Goal
  healthNotes: string
  kcal: string
  protein: string
  carbs: string
  fat: string
  drinksAlcohol: boolean | null
  tracksSkin: boolean | null
}

const typedNum = (s: string) => (s.trim() === '' ? null : Number(s))
const asText = (n: number | null) => (n === null ? '' : String(n))

const toForm = (p: ProfileData): Form => ({
  name: p.displayName,
  age: String(p.age),
  sex: p.sex,
  ft: String(Math.floor(p.heightIn / 12)),
  inch: String(p.heightIn % 12),
  lb: String(p.weightLb),
  activity: String(p.activity),
  goal: p.goal,
  healthNotes: p.healthNotes,
  kcal: asText(p.customKcal),
  protein: asText(p.customProtein),
  carbs: asText(p.customCarbs),
  fat: asText(p.customFat),
  drinksAlcohol: p.drinksAlcohol,
  tracksSkin: p.tracksSkin,
})

const fromForm = (f: Form): ProfileData => ({
  displayName: f.name.trim(),
  age: f.age === '' ? NaN : +f.age,
  sex: f.sex,
  heightIn: (+f.ft || 0) * 12 + (+f.inch || 0),
  weightLb: f.lb === '' ? NaN : +f.lb,
  activity: +f.activity,
  goal: f.goal,
  healthNotes: f.healthNotes.trim(),
  customKcal: typedNum(f.kcal),
  customProtein: typedNum(f.protein),
  customCarbs: typedNum(f.carbs),
  customFat: typedNum(f.fat),
  drinksAlcohol: f.drinksAlcohol,
  tracksSkin: f.tracksSkin,
})

interface Props {
  profile: ProfileData
  onSave: (p: ProfileData) => Promise<void>
  water: WaterSettings | undefined
  onWaterSaved: (message: string) => void
  email: string
  onSignOut: () => void
}

export function Profile({ profile, onSave, water, onWaterSaved, email, onSignOut }: Props) {
  const [form, setForm] = useState<Form>(() => toForm(profile))
  const [status, setStatus] = useState('')
  const [statusAt, setStatusAt] = useState<'goals' | 'form'>('form')
  const [saving, setSaving] = useState(false)
  const [editingGoals, setEditingGoals] = useState(false)
  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm((f) => ({ ...f, [k]: v }))
    setStatus('')
  }

  const typed = fromForm(form)
  const problem = profileProblem(typed) ?? answersProblem(typed)
  const draft = previewProfile(typed)
  const t = targetsFor(draft)
  const g = GOALS[draft.goal]
  const calc = calculatedTargets(draft)
  const follow = targetsFor({ ...draft, customProtein: null, customCarbs: null, customFat: null })
  const anyCustom = [typed.customKcal, typed.customProtein, typed.customCarbs, typed.customFat].some((v) => v !== null)

  const save = (at: 'goals' | 'form') => {
    setStatusAt(at)
    if (problem) return setStatus(problem)
    setSaving(true)
    onSave(cleanAnswers(typed)).then(
      () => setStatus('Saved. Your targets are updated.'),
      (err: unknown) => setStatus(err instanceof Error ? err.message : 'Could not save.'),
    ).finally(() => setSaving(false))
  }

  const tiles = [
    { label: 'kcal', value: fmt(t.kcal), mine: typed.customKcal !== null },
    { label: 'protein', value: `${t.protein}g`, mine: typed.customProtein !== null },
    { label: 'carbs', value: `${t.carbs}g`, mine: typed.customCarbs !== null },
    { label: 'fat', value: `${t.fat}g`, mine: typed.customFat !== null },
  ]
  const goalField = (key: 'kcal' | 'protein' | 'carbs' | 'fat', label: string, hint: number) => (
    <label htmlFor={`goal-${key}`}>{label}
      <input id={`goal-${key}`} type="number" inputMode="numeric" min="0" step="1" placeholder={String(hint)} value={form[key]} onChange={(e) => set(key, e.target.value)} />
    </label>
  )

  return (
    <section className="col" id="v-me">
      <div className="greet"><div><small>Profile</small><span className="h">Your targets</span></div></div>

      <div className="hero">
        <button type="button" className="pro-hero" aria-expanded={editingGoals} aria-controls="goals" onClick={() => setEditingGoals((o) => !o)}>
          {tiles.map((x) => (
            <span className="pt" key={x.label}><b>{x.value}</b><span>{x.label}{x.mine ? ' · yours' : ''}</span></span>
          ))}
        </button>
        <p className="note-s" style={{ margin: '14px 0 0', color: 'var(--hero-muted)', position: 'relative', zIndex: 1 }}>
          {editingGoals ? 'Type your own goals below.' : anyCustom ? 'Tap to change your goals.' : 'Tap a number to set your own goal.'}
          {' '}You burn about {fmt(t.tdee)} kcal a day. {g.name}: {g.delta > 0 ? '+' : ''}{g.delta} kcal. BMI {t.bmi}. All numbers are estimates.
        </p>
      </div>

      {editingGoals && (
        <div className="card" id="goals">
          <div className="h">Your own goals</div>
          <p className="note-s" style={{ margin: '0 0 12px' }}>
            Leave a box empty to use the calculated number (shown faint). Macros you leave empty follow your calorie goal.
          </p>
          <div className="form">
            {goalField('kcal', 'Calories (kcal)', calc.kcal)}
            {goalField('protein', 'Protein (g)', follow.protein)}
            {goalField('carbs', 'Carbs (g)', follow.carbs)}
            {goalField('fat', 'Fat (g)', follow.fat)}
            <p className="note-s full" style={{ margin: 0 }}>
              Your macros come to {fmt(t.protein * 4 + t.carbs * 4 + t.fat * 9)} kcal, against a goal of {fmt(t.kcal)}.
            </p>
            <button type="button" className="pill" disabled={saving || !anyCustom} onClick={() => setForm((f) => ({ ...f, kcal: '', protein: '', carbs: '', fat: '' }))}>Use calculated</button>
            <button type="button" className="go" disabled={saving} onClick={() => save('goals')}>{saving ? 'Saving…' : 'Save goals'}</button>
            <span className="note-s full" role="status">{statusAt === 'goals' ? status : ''}</span>
          </div>
        </div>
      )}

      <div className="card">
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            save('form')
          }}
        >
          <label htmlFor="sName" className="full">Name
            <input id="sName" autoComplete="given-name" maxLength={40} value={form.name} onChange={(e) => set('name', e.target.value)} />
          </label>
          <label htmlFor="sAge">Age<input id="sAge" type="number" inputMode="numeric" value={form.age} onChange={(e) => set('age', e.target.value)} /></label>
          <label htmlFor="sSex">Sex
            <select id="sSex" value={form.sex} onChange={(e) => set('sex', e.target.value as 'm' | 'f')}>
              <option value="m">Male</option>
              <option value="f">Female</option>
            </select>
          </label>
          <label htmlFor="sFt">Height (ft)<input id="sFt" type="number" inputMode="numeric" value={form.ft} onChange={(e) => set('ft', e.target.value)} /></label>
          <label htmlFor="sIn">Height (in)<input id="sIn" type="number" inputMode="numeric" value={form.inch} onChange={(e) => set('inch', e.target.value)} /></label>
          <label htmlFor="sLb" className="full">Weight today (lb)<input id="sLb" type="number" step="0.1" inputMode="decimal" value={form.lb} onChange={(e) => set('lb', e.target.value)} /></label>
          <label htmlFor="sAct" className="full">Activity
            <select id="sAct" value={form.activity} onChange={(e) => set('activity', e.target.value)}>
              <option value="1.2">Mostly sitting</option>
              <option value="1.375">Light (1-3 workouts a week)</option>
              <option value="1.55">Moderate (3-5 a week)</option>
              <option value="1.725">Very active (6-7 a week)</option>
            </select>
          </label>
          <label htmlFor="sGoal" className="full">Goal
            <select id="sGoal" value={form.goal} onChange={(e) => set('goal', e.target.value as Goal)}>
              <option value="lose">Lose about 1 lb a week</option>
              <option value="lose_slow">Lose about 0.5 lb a week</option>
              <option value="maintain">Maintain weight</option>
              <option value="gain">Build muscle (lean gain)</option>
            </select>
          </label>
          <AboutYouQuestions age={typed.age} drinksAlcohol={form.drinksAlcohol} tracksSkin={form.tracksSkin} onChange={(k, v) => set(k, v)} />
          <label htmlFor="sHealth" className="full">Health notes for your coach
            <textarea id="sHealth" rows={3} value={form.healthNotes} placeholder="Conditions, medication, allergies, foods you avoid" onChange={(e) => set('healthNotes', e.target.value)} />
          </label>
          <button type="submit" className="go full" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          <span className="note-s full" role="status">{statusAt === 'form' ? status : ''}</span>
        </form>
      </div>

      {water && <WaterSettingsCard key={JSON.stringify(water)} settings={water} onSaved={onWaterSaved} />}

      {import.meta.env.MODE !== 'demo' && <ChangePasswordCard />}

      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span className="note-s" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>Signed in as {email}</span>
        <button className="pill danger" style={{ flex: "none", whiteSpace: "nowrap" }} onClick={onSignOut}>Log out</button>
      </div>
    </section>
  )
}
