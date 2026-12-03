import { useEffect, useMemo, useState } from 'react'
import { ApiClient, ApiError, type User } from '../shared/api/client'
import { errorMessage } from '../shared/api/errorMessage'
import { buildingId, currentRoute, navigate } from '../shared/navigation/hashRoutes'
import { LoadState } from '../shared/ui/LoadState'
import { AdminScreen } from '../features/admin/AdminScreen'
import { AuthScreen } from '../features/auth/AuthScreen'
import { HelpScreen } from '../features/campus/HelpScreen'
import { HubScreen } from '../features/campus/HubScreen'
import { ProfileScreen } from '../features/profile/ProfileScreen'
import { ResultsScreen } from '../features/profile/ResultsScreen'
import './styles.css'

const tokenKey = 'tvoyvybor.accessToken'
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api'

function App() {
  const [route, setRoute] = useState(currentRoute)
  const [user, setUser] = useState<User | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [sessionError, setSessionError] = useState('')
  const [sessionRevision, setSessionRevision] = useState(0)
  const api = useMemo(() => new ApiClient(apiBaseUrl, () => localStorage.getItem(tokenKey), () => {
    localStorage.removeItem(tokenKey)
    setUser(null)
    navigate('login')
  }), [])

  useEffect(() => {
    const updateRoute = () => setRoute(currentRoute())
    window.addEventListener('hashchange', updateRoute)
    return () => window.removeEventListener('hashchange', updateRoute)
  }, [])
  useEffect(() => {
    let active = true
    if (!localStorage.getItem(tokenKey)) { setCheckingSession(false); return }
    api.me().then((profile) => {
      if (active) {
        setUser(profile)
        if (currentRoute() === 'login' || currentRoute() === 'register') navigate('hub')
      }
    }).catch((error) => {
      if (active && !(error instanceof ApiError && error.status === 401)) setSessionError(errorMessage(error))
    }).finally(() => { if (active) setCheckingSession(false) })
    return () => { active = false }
  }, [api, sessionRevision])

  async function authenticate(email: string, password: string, register: boolean) {
    if (register) await api.register(email, password)
    const token = await api.login(email, password)
    localStorage.setItem(tokenKey, token.access_token)
    try {
      setUser(await api.me())
      navigate('hub')
    } catch (error) {
      localStorage.removeItem(tokenKey)
      throw error
    }
  }
  function logout() {
    localStorage.removeItem(tokenKey)
    setUser(null)
    navigate('login')
  }

  if (checkingSession) return <main className="centered"><p>Проверяем сессию…</p></main>
  if (sessionError) return <main className="centered"><LoadState error={sessionError} retry={() => { setSessionError(''); setCheckingSession(true); setSessionRevision((value) => value + 1) }} /></main>
  if (!user) return <AuthScreen register={route === 'register'} onSubmit={authenticate} />
  return <div className="app-shell">
    <header className="site-header" hidden={route !== 'admin'}>
      <a className="brand" href="#/hub">ТвойВыбор.exe</a>
      <nav aria-label="Основная навигация">
        <a href="#/hub" aria-current={route === 'hub' ? 'page' : undefined}>Хаб</a>
        <a href="#/profile" aria-current={route === 'profile' ? 'page' : undefined}>Профиль</a>
        <a href="#/results" aria-current={route === 'results' ? 'page' : undefined}>Результаты</a>
        <a href="#/help" aria-current={route === 'help' ? 'page' : undefined}>Помощь</a>
        {user.role === 'admin' && <a href="#/admin" aria-current={route === 'admin' ? 'page' : undefined}>Администрирование</a>}
      </nav>
      <div className="account"><span>{user.email}</span><button type="button" onClick={logout}>Выйти</button></div>
    </header>
    <div hidden={route !== 'hub' && route !== 'building'}><HubScreen key={user.id} api={api} user={user} onOnboardingComplete={setUser} initialBuildingId={route === 'building' ? buildingId() : null} active={route === 'hub' || route === 'building'} logout={logout} /></div>
    {route === 'profile' ? <ProfileScreen api={api} /> : route === 'results' ? <ResultsScreen api={api} /> : route === 'help' ? <HelpScreen /> : route === 'admin' ? user.role === 'admin' ? <AdminScreen api={api} /> : <main className="content"><section className="panel"><h1>Нет доступа</h1><p>Управление контентом доступно только администраторам.</p></section></main> : null}
  </div>
}

export default App
