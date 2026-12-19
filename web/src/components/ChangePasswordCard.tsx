import { useState } from 'react'
import { passwordProblem } from '../lib/password'
import { supabase } from '../lib/supabase'

export function ChangePasswordCard() {
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState({ text: '', err: false })

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    const problem = passwordProblem(next, again)
    if (problem) return setStatus({ text: problem, err: true })
    setBusy(true)
    setStatus({ text: 'Saving…', err: false })
    const { error } = (await supabase?.auth.updateUser({ password: next })) ?? { error: new Error('Not signed in.') }
    setBusy(false)
    if (error) return setStatus({ text: error.message, err: true })
    setNext('')
    setAgain('')
    setStatus({ text: 'Password changed.', err: false })
  }

  return (
    <div className="card">
      <div className="h">Change password</div>
      <form className="form" onSubmit={(e) => void save(e)}>
        <label htmlFor="pwNew" className="full">New password
          <input id="pwNew" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label htmlFor="pwAgain" className="full">Type it again
          <input id="pwAgain" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
        </label>
        <button type="submit" className="go full" disabled={busy || !next}>{busy ? 'Saving…' : 'Change password'}</button>
        <span className={`note-s full${status.err ? ' err' : ''}`} role="status">{status.text}</span>
      </form>
    </div>
  )
}
