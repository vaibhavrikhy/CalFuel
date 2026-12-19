import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(
        error.message === 'Invalid login credentials'
          ? 'That email and password don\'t match.'
          : error.status === 429
            ? 'Too many tries. Wait a minute and try again.'
            : 'Couldn\'t sign in. Check your connection and try again.',
      )
    }
  }

  return (
    <main className="gutter">
      <section className="col">
        <div className="greet"><div><small>CalFuel</small><span className="h">Welcome back</span></div></div>
        <div className="card">
          <form className="form" onSubmit={signIn}>
            <label htmlFor="email" className="full">Email
              <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label htmlFor="password" className="full">Password
              <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <button type="submit" className="go full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
            <span className="note-s full status err" role="alert">{error}</span>
          </form>
        </div>
      </section>
    </main>
  )
}

export function NotConfigured() {
  return (
    <main className="gutter">
      <section className="col">
        <div className="greet"><div><small>Setup needed</small><span className="h">Connect Supabase</span></div></div>
        <div className="card">
          <p style={{ margin: 0 }}>
            The app can't find its Supabase settings (the project URL and the publishable key). Add them and restart.
          </p>
        </div>
      </section>
    </main>
  )
}
