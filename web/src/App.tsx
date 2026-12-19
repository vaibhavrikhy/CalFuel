import { useState } from 'react'
import { Defs } from './components/Defs'
import { Bars, Camera, Chat, Home, User } from './components/icons'
import { LogSheet, type SheetMode } from './components/LogSheet'
import { getDay, getProfile, getWaterSettings, putProfile } from './lib/api'
import { localDate } from './lib/dates'
import { features, needsAnswers } from './lib/features'
import { supabase } from './lib/supabase'
import type { Profile as ProfileData } from './lib/targets'
import { useLoad } from './lib/useLoad'
import { useSession } from './lib/useSession'
import { Coach } from './screens/Coach'
import { Login, NotConfigured } from './screens/Login'
import { Profile } from './screens/Profile'
import { QuickQuestions } from './screens/QuickQuestions'
import { Setup } from './screens/Setup'
import { Today } from './screens/Today'
import { Week } from './screens/Week'

type Tab = 'today' | 'week' | 'coach' | 'me'

const DEMO = import.meta.env.MODE === 'demo'

const TABS: { id: Tab; label: string; icon: () => React.JSX.Element }[] = [
  { id: 'today', label: 'Today', icon: Home },
  { id: 'week', label: 'Week', icon: Bars },
  { id: 'coach', label: 'Coach', icon: Chat },
  { id: 'me', label: 'Profile', icon: User },
]

export default function App() {
  const session = useSession()
  if (DEMO) return <Main email="sam@example.com" />
  if (!supabase) return <NotConfigured />
  if (session === undefined) return null
  if (!session) return <Login />
  return <Main email={session.user.email ?? ''} />
}

function Main({ email }: { email: string }) {
  const [tab, setTab] = useState<Tab>('today')
  const [sheet, setSheet] = useState<{ open: boolean; mode?: SheetMode; n: number }>({ open: false, n: 0 })
  const [viewDate, setViewDate] = useState(localDate())
  const [version, setVersion] = useState(0)
  const [toast, setToast] = useState('')
  const day = useLoad(() => getDay(viewDate), [viewDate, version])
  const profile = useLoad(getProfile, [version])
  const water = useLoad(getWaterSettings, [version])

  const openSheet = (mode?: SheetMode) => setSheet((s) => ({ open: true, mode, n: s.n + 1 }))
  const closeSheet = () => setSheet((s) => ({ ...s, open: false }))
  const changed = (message: string) => {
    setVersion((v) => v + 1)
    setToast(message)
    window.setTimeout(() => setToast(''), 3200)
  }
  const signOut = () => (DEMO ? location.reload() : void supabase?.auth.signOut())
  const saveProfile = async (p: ProfileData) => {
    await putProfile(p)
    changed('Profile saved')
  }

  if (profile.data === undefined && !profile.error) {
    return <main className="gutter"><section className="col"><p className="status">Loading…</p></section></main>
  }
  if (profile.data && profile.data.profile === null) {
    return <><Defs /><Setup onSave={saveProfile} onSignOut={signOut} /><div className={`toast${toast ? ' on' : ''}`} role="status">{toast}</div></>
  }
  if (profile.data?.profile && needsAnswers(profile.data.profile)) {
    return <><Defs /><QuickQuestions profile={profile.data.profile} onSave={saveProfile} /><div className={`toast${toast ? ' on' : ''}`} role="status">{toast}</div></>
  }
  const name = profile.data?.profile?.displayName ?? ''
  const show = features(profile.data?.profile)
  const slot = TABS.findIndex((t) => t.id === tab)
  const pillLeft = `calc(${slot} * (100% - 76px) / 4 + ${slot >= 2 ? 76 : 0}px)`

  const tabButton = ({ id, label, icon: Icon }: (typeof TABS)[number]) => (
    <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
      <Icon />
      {label}
    </button>
  )

  return (
    <>
      <Defs />
      {DEMO && (
        <div className="demo-bar" role="note">
          <span>Demo · sample data, not saved</span>
          <button onClick={() => location.reload()}>Start over</button>
        </div>
      )}
      <main className="gutter">
        {tab === 'today' && (
          <Today name={name} day={day.data} error={day.error} viewDate={viewDate} version={version} onViewDate={setViewDate} onLog={openSheet} onChanged={changed} show={show} />
        )}
        {tab === 'week' && <Week version={version} show={show} />}
        {tab === 'coach' && <Coach name={name} show={show} />}
        {tab === 'me' && (profile.data?.profile ? (
          <Profile key={JSON.stringify(profile.data.profile)} profile={profile.data.profile} onSave={saveProfile} water={water.data} onWaterSaved={changed} email={email} onSignOut={signOut} />
        ) : (
          <section className="col">
            {profile.error ? <p className="status err" role="alert">{profile.error}</p> : <p className="status">Loading…</p>}
          </section>
        ))}
      </main>

      <nav className="nav gutter" role="tablist">
        <div className="col">
          <span className="tab-pill" aria-hidden="true" style={{ left: pillLeft }} />
          {tabButton(TABS[0])}
          {tabButton(TABS[1])}
          <button className="fab" aria-label="Add" onClick={() => openSheet()}><Camera /></button>
          {tabButton(TABS[2])}
          {tabButton(TABS[3])}
        </div>
      </nav>

      <LogSheet key={sheet.n} open={sheet.open} initialMode={sheet.mode} waterUnit={water.data?.unit ?? 'ml'} show={show} date={viewDate} onClose={closeSheet} onSaved={changed} />
      <div className={`toast${toast ? ' on' : ''}`} role="status">{toast}</div>
    </>
  )
}
