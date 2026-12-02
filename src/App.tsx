import { Questionnaire } from './campusos/Questionnaire'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiClient, ApiError, type Achievement, type ActivityProfile, type AdminScenario, type AdminScenarioInput, type AdminTask, type AdminTaskInput, type Direction, type Quest, type QuestionnaireView, type Scenario, type User } from './api'
import { GameCanvas } from './GameCanvas'
import { CampusCanvas } from './CampusCanvas'
import { WorldControls } from './WorldControls'
import { Dialogue } from './Dialogue'
export { Dialogue } from './Dialogue'
import { returnPosition, type CampusEntry, type CampusPosition } from './campusReturn'
import { CampusPhone } from './campusos/CampusPhone'
import { ActivitySummary } from './campusos/ActivitySummary'
import { CareerProfile } from './campusos/CareerProfile'
import { ActivityReflectionV2 } from './campusos/ActivityReflectionV2'
import { ActivityReflection } from './campusos/ActivityReflection'
import { activityLabel, questStatus } from './campusos/activityLabels'
import { QuestConversation, QuestInteraction } from './campusos/QuestInteraction'
import { locationFor, mainBuilding } from './world'
import './style.css'

const tokenKey = 'tvoyvybor.accessToken'
const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api'
type Route = 'login' | 'register' | 'hub' | 'building' | 'profile' | 'results' | 'admin' | 'help'

function currentRoute(): Route {
  const path = window.location.hash.slice(2).split('?')[0]
  if (path.startsWith('game/')) return 'hub'
  if (path.startsWith('building/')) return 'building'
  return path === 'register' || path === 'hub' || path === 'profile' || path === 'results' || path === 'admin' || path === 'help' ? path : 'login'
}
function navigate(route: Route) { window.location.hash = `/${route}` }
function openQuestFromProfile(id: number) { window.location.hash = `/hub?questId=${id}` }
function buildingId() { const id = window.location.hash.slice(11); if (id === 'main') return 'main' as const; const value = Number(id); return Number.isInteger(value) && value > 0 ? value : null }
function errorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 401) return 'Сессия завершилась. Войдите снова.'
  return error instanceof Error ? error.message : 'Не удалось загрузить данные.'
}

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

function AuthScreen({ register, onSubmit }: { register: boolean, onSubmit: (email: string, password: string, register: boolean) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true)
    try { await onSubmit(email, password, register) }
    catch (cause) { setError(cause instanceof ApiError && cause.status === 401 ? 'Неверный адрес электронной почты или пароль.' : errorMessage(cause)) }
    finally { setBusy(false) }
  }
  return <main className="auth-layout">
    <div className="auth-intro"><span className="eyebrow">Профориентационная игра</span><h1>ТвойВыбор.exe</h1><p>Исследуйте IT-направления и наблюдайте, как ваши решения формируют профиль интересов.</p></div>
    <form className="panel auth-form" onSubmit={submit}>
      <h2>{register ? 'Создать аккаунт' : 'Войти в игру'}</h2>
      <label>Электронная почта<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>Пароль<input type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}</button>
      <p>{register ? 'Уже есть аккаунт?' : 'Нет аккаунта?'} <a href={register ? '#/login' : '#/register'} onClick={() => setError('')}>{register ? 'Войти' : 'Зарегистрироваться'}</a></p>
    </form>
  </main>
}

function LoadState({ error, retry }: { error: string, retry: () => void }) {
  return <div className="panel"><p className="error" role="alert">{error}</p><button type="button" onClick={retry}>Повторить</button></div>
}

export function HubScreen({ api, user, onOnboardingComplete, initialBuildingId = null, active = true, logout = () => {} }: { api: ApiClient, user: User, onOnboardingComplete: (user: User) => void, initialBuildingId?: number | 'main' | null, active?: boolean, logout?: () => void }) {
  const [data, setData] = useState<Direction[] | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    api.directions().then((directions) => { if (active) setData(directions) }).catch((cause) => { if (active) setError(errorMessage(cause)) })
    return () => { active = false }
  }, [api, revision])
  const knownDirections = useMemo(() => data?.filter((direction) => locationFor(direction.slug)) ?? [], [data])
  return <main className="game-shell">
    {error ? <LoadState error={error} retry={() => { setError(''); setRevision((value) => value + 1) }} /> : !data ? <p className="game-loading">Загружаем кампус…</p> : <GameShell api={api} user={user} onOnboardingComplete={onOnboardingComplete} logout={logout} directions={knownDirections} initialBuildingId={initialBuildingId} firstVisit={!user.intro_completed} active={active} />}
  </main>
}

function GameShell({ api, user, onOnboardingComplete, logout, directions, initialBuildingId, firstVisit, active }: { api: ApiClient, user: User, onOnboardingComplete: (user: User) => void, logout: () => void, directions: Direction[], initialBuildingId: number | 'main' | null, firstVisit: boolean, active: boolean }) {
  const requestedQuest = Number(new URLSearchParams(window.location.hash.split('?')[1] ?? '').get('questId')) || null
  const [phone, setPhone] = useState(false)
  const [phoneProfile, setPhoneProfile] = useState(false)
  const [questionnaire, setQuestionnaire] = useState<QuestionnaireView | null>(null)
  const openQuestionnaire = useCallback((view: QuestionnaireView = 'overview') => setQuestionnaire(view), [])
  const [questionnaireRevision, setQuestionnaireRevision] = useState(0)
  const [questionnaireOffer, setQuestionnaireOffer] = useState(false)
  const [workQuestId, setWorkQuestId] = useState<number | null>(null)
  const [interaction, setInteraction] = useState<'npc' | 'server' | 'terminal' | null>(null)
  const [quests, setQuests] = useState<Quest[]>([])
  const [story, setStory] = useState<{ final_quest_unlocked: boolean, final_quest_completed: boolean } | null>(null)
  const [sceneReady, setSceneReady] = useState(false); const [minimumElapsed, setMinimumElapsed] = useState(false)
  const [awards, setAwards] = useState<Achievement[]>([])
  const showAwards = useCallback((items: Achievement[]) => { if (items.length) setAwards(items) }, [])
  useEffect(() => { if (!awards.length) return; const timer = window.setTimeout(() => setAwards([]), 4500); return () => window.clearTimeout(timer) }, [awards])
  const [questError, setQuestError] = useState('')
  const [questsLoading, setQuestsLoading] = useState(true)
  const questRequests = useRef({ latest: 0 })
  const storyRevision = useRef(0)
  const applyStory = useCallback((state: NonNullable<typeof story>) => {
    storyRevision.current++
    setStory(state)
  }, [])
  const reloadQuests = useCallback(async () => {
    const requests = questRequests.current
    const request = ++requests.latest
    const storyAtStart = storyRevision.current
    setQuestsLoading(true)
    try {
      const [updatedQuests, updatedStory] = await Promise.all([api.quests(), api.gameState()])
      if (request !== requests.latest) return
      setQuests(updatedQuests)
      if (storyAtStart === storyRevision.current) setStory(updatedStory)
      setQuestError('')
    } catch (error) {
      if (request !== requests.latest) return
      setQuestError(errorMessage(error))
      throw error
    } finally {
      if (request === requests.latest) setQuestsLoading(false)
    }
  }, [api])
  useEffect(() => {
    const requests = questRequests.current
    void reloadQuests().catch(() => {})
    return () => { requests.latest++ }
  }, [reloadQuests])
  const savedPosition = useMemo(() => {
    try { const raw = localStorage.getItem(`player_position_${user.id}`); const value = raw ? JSON.parse(raw) : null; const validScene = value?.scene === 'campus' ? value.x >= 0 && value.x <= 800 && value.y >= 0 && value.y <= 600 : ['narrator', 'backend', 'frontend', 'analytics'].includes(value?.scene) && value.x >= 0 && value.x <= 800 && value.y >= 0 && value.y <= 450; return value && validScene && Number.isFinite(value.x) && Number.isFinite(value.y) ? value as { scene: string, x: number, y: number } : null } catch { return null }
  }, [user.id])
  const savedBuilding = savedPosition && savedPosition.scene !== 'campus' ? savedPosition.scene === 'narrator' ? mainBuilding : directions.find(d => d.slug === savedPosition.scene) ?? null : null
  const [building, setBuilding] = useState<Direction | null>(() => firstVisit ? mainBuilding : savedBuilding ?? (initialBuildingId === 'main' ? mainBuilding : directions.find((item) => item.id === initialBuildingId) ?? null))
  const initialRouteProcessed = useRef(false)
  const lastRouteBuilding = useRef(initialBuildingId)
  const [dialogue, setDialogue] = useState(false); const [action, setAction] = useState<string | null>(null); const [transition, setTransition] = useState<'idle' | 'closing' | 'loading' | 'opening'>('idle'); const [fullscreen, setFullscreen] = useState(false); const shell = useRef<HTMLDivElement>(null)
  const actionTrigger = useRef<() => void>(() => {})
  const actionButton = useRef<HTMLButtonElement>(null)
  const campusEntry = useRef<CampusEntry | null>(null)
  const campusPosition = useRef<CampusPosition>({ x: 400, y: 330 })
  const updateCampusPosition = useCallback((position: CampusPosition) => { campusPosition.current = position }, [])
  const [campusSpawn, setCampusSpawn] = useState<CampusPosition | undefined>(() => !firstVisit && savedPosition?.scene === 'campus' ? { x: savedPosition.x, y: savedPosition.y } : undefined)
  const [buildingSpawn, setBuildingSpawn] = useState<{ x: number, y: number } | undefined>(() => firstVisit ? { x: 370, y: 250 } : savedPosition && savedPosition.scene !== 'campus' ? { x: savedPosition.x, y: savedPosition.y } : undefined)
  const [mentorStep, setMentorStep] = useState<number | null>(null)
  const sceneModal = dialogue || interaction !== null || mentorStep !== null || questionnaireOffer
  const phoneBlocked = !active || firstVisit || sceneModal || questionnaire !== null || transition !== 'idle'
  const worldBlocked = phoneBlocked || phone
  const worldWasBlocked = useRef(false)
  const phoneOpener = useRef<HTMLElement | null>(null)
  const openPhone = useCallback(() => {
    if (phoneBlocked) return
    phoneOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPhone(true)
  }, [phoneBlocked])
  useEffect(() => {
    if (requestedQuest !== null && !phoneBlocked) openPhone()
  }, [requestedQuest, phoneBlocked, openPhone])
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (worldBlocked || event.key !== 'Tab' || event.repeat) return
      event.preventDefault()
      openPhone()
    }
    window.addEventListener('keydown', handle, true)
    return () => window.removeEventListener('keydown', handle, true)
  }, [worldBlocked, openPhone])
  useEffect(() => {
    if (active && worldWasBlocked.current && !worldBlocked) {
      const opener = phoneOpener.current
      if (opener?.isConnected && shell.current?.contains(opener)) opener.focus()
      else shell.current?.focus()
      phoneOpener.current = null
    }
    worldWasBlocked.current = worldBlocked
  }, [active, worldBlocked])
  const lastPositionWrite = useRef(0)
  const savePosition = useCallback((scene: string, position: { x: number, y: number }, force = false) => {
    if (!force && Date.now() - lastPositionWrite.current < 1500) return
    try { localStorage.setItem(`player_position_${user.id}`, JSON.stringify({ scene, x: position.x, y: position.y })); lastPositionWrite.current = Date.now() } catch { /* storage can be disabled */ }
  }, [user.id])
  const playerPosition = useRef<{ x: number, y: number }>(buildingSpawn ?? campusSpawn ?? { x: 370, y: 250 })
  const activeScene = useRef(building?.slug ?? 'campus')
  activeScene.current = building?.slug ?? 'campus'
  const saveAndLogout = useCallback(() => { savePosition(activeScene.current, playerPosition.current, true); logout() }, [logout, savePosition])
  useEffect(() => {
    const persist = () => savePosition(activeScene.current, playerPosition.current, true)
    window.addEventListener('pagehide', persist)
    document.addEventListener('visibilitychange', persist)
    return () => { window.removeEventListener('pagehide', persist); document.removeEventListener('visibilitychange', persist) }
  }, [savePosition])
  useEffect(() => { if (active && firstVisit && building?.slug === 'narrator' && sceneReady && transition === 'idle') setMentorStep(0) }, [active, firstVisit, building?.slug, sceneReady, transition])
  const workQuests = quests.filter(q => q.location_slug === building?.slug && q.status === 'active' && q.gameplay)
  const workQuest = workQuests.find(q => q.id === workQuestId) ?? workQuests.find(q => q.tracked) ?? workQuests[0]
  const location = building ? locationFor(building.slug) : undefined
  useEffect(() => {
    if (transition !== 'loading') return
    const timer = window.setTimeout(() => setMinimumElapsed(true), 2400)
    return () => window.clearTimeout(timer)
  }, [transition])
  useEffect(() => {
    if (transition !== 'loading' || !sceneReady || !minimumElapsed) return
    setTransition('opening')
  }, [transition, sceneReady, minimumElapsed])
  useEffect(() => {
    if (transition !== 'opening') return
    const timer = window.setTimeout(() => setTransition('idle'), 320)
    return () => window.clearTimeout(timer)
  }, [transition])
  useEffect(() => {
    if (!initialRouteProcessed.current) {
      initialRouteProcessed.current = true
      if (firstVisit) setBuilding(mainBuilding)
      else if (savedBuilding) setBuilding(savedBuilding)
      else if (initialBuildingId !== null) setBuilding(initialBuildingId === 'main' ? mainBuilding : directions.find((item) => item.id === initialBuildingId) ?? mainBuilding)
      else setBuilding(null)
      return
    }
    if (lastRouteBuilding.current !== initialBuildingId) {
      lastRouteBuilding.current = initialBuildingId
      const selected = initialBuildingId === 'main' ? mainBuilding : directions.find((item) => item.id === initialBuildingId)
      setBuilding(initialBuildingId === null ? null : selected ?? mainBuilding)
      return
    }
    if (savedBuilding) setBuilding(savedBuilding)
  }, [directions, initialBuildingId, firstVisit, savedBuilding])
  useEffect(() => { const sync = () => { setFullscreen(document.fullscreenElement === shell.current); if (!document.fullscreenElement) shell.current?.focus() }; document.addEventListener('fullscreenchange', sync); return () => document.removeEventListener('fullscreenchange', sync) }, [])
  const changePlace = useCallback((next: Direction | null) => {
    if (transition !== 'idle') return
    if (!next && building) { const position = returnPosition(building.slug, campusEntry.current); setCampusSpawn(position); if (position) { playerPosition.current = position; savePosition('campus', position, true) } }
    setAction(null); setDialogue(false); setSceneReady(false); setMinimumElapsed(false); setTransition('closing')
    window.setTimeout(() => { setBuilding(next); if (currentRoute() === 'hub' || currentRoute() === 'building') window.location.hash = next ? `#/building/${next.slug === 'narrator' ? 'main' : next.id}` : '#/hub'; setTransition('loading') }, 280)
  }, [transition, building, savePosition])
  useEffect(() => {
    let timer: number | undefined
    const actionElement = actionButton.current
    const handle = (event: KeyboardEvent) => {
      if (timer !== undefined || event.repeat || event.code !== 'KeyE' || worldBlocked || !actionElement) return
      event.preventDefault()
      const button = actionElement
      button.classList.add('key-pressed')
      timer = window.setTimeout(() => { timer = undefined; button.classList.remove('key-pressed'); button.click() }, 120)
    }
    window.addEventListener('keydown', handle)
    return () => { window.removeEventListener('keydown', handle); if (timer !== undefined) window.clearTimeout(timer); actionElement?.classList.remove('key-pressed') }
  }, [worldBlocked, action])
  const [fullscreenError, setFullscreenError] = useState('')
  async function toggleFullscreen() {
    setFullscreenError('')
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await shell.current?.requestFullscreen()
    } catch { setFullscreenError('Не удалось переключить полноэкранный режим.') }
  }
  return <section className="play-area" ref={shell} tabIndex={-1} aria-label="Игровая область">
    <div className="world-layer" inert={worldBlocked}>
    <WorldControls fullscreen={fullscreen} toggleFullscreen={() => void toggleFullscreen()} openPhone={openPhone} isAdmin={user.role === 'admin'} />
    {building && location ? <GameCanvas initialPosition={buildingSpawn} onPositionChange={(position) => { playerPosition.current = position; savePosition(building.slug, position) }} onActionReady={(invoke) => { actionTrigger.current = invoke }} onReady={() => setSceneReady(true)} directionSlug={building.slug} stationSolved={!!workQuest?.gameplay?.state.success} blocked={worldBlocked} onActionChange={setAction} onInteract={() => building.slug === 'narrator' || quests.some(q => q.location_slug === building.slug && q.gameplay) ? setInteraction('npc') : setDialogue(true)} onObject={setInteraction} onExit={() => changePlace(null)} /> : <CampusCanvas onPositionChange={(position) => { playerPosition.current = position; updateCampusPosition(position); savePosition('campus', position) }} onActionReady={(invoke) => { actionTrigger.current = invoke }} initialPosition={campusSpawn} onReady={() => setSceneReady(true)} directions={directions} blocked={worldBlocked} onActionChange={setAction} onEnter={(direction, position) => { campusEntry.current = { slug: direction.slug, position }; setBuildingSpawn({ x: 370, y: 250 }); playerPosition.current = { x: 370, y: 250 }; savePosition(direction.slug, playerPosition.current, true); changePlace(direction) }} />}
    {action && !worldBlocked && <button ref={actionButton} type="button" className="action-prompt" onClick={() => actionTrigger.current()}><kbd>E</kbd><span>{action}</span></button>}
    {questError && <div role="alert" className="quest-error">{questError} <button type="button" onClick={() => void reloadQuests().catch(() => {})}>Повторить</button></div>}
    {fullscreenError && <p role="alert" className="fullscreen-error">{fullscreenError}</p>}
    </div>
    {phone && <div hidden={phoneBlocked}><CampusPhone suspended={phoneBlocked} profileRevision={questionnaireRevision} initialProfile={phoneProfile} initialQuestId={requestedQuest} api={api} user={user} quests={quests} loading={questsLoading} loadError={questError} reload={reloadQuests} close={() => { setPhone(false); setPhoneProfile(false); if (requestedQuest !== null) navigate('hub'); shell.current?.focus() }} logout={saveAndLogout} position={building && location ? location.campusPortal : campusPosition.current} currentBuilding={building?.slug} finalQuestUnlocked={!!story?.final_quest_unlocked && !story.final_quest_completed} finalQuestCompleted={!!story?.final_quest_completed} onFinalQuest={() => { setPhone(false); shell.current?.focus() }} onQuestionnaire={openQuestionnaire} profile={<><ProfileScreen api={api} compact /><ResultsScreen api={api} compact /></>} /></div>}
    {awards.length > 0 && <div className="quest-award-toast" role="status" aria-live="polite">{awards.map(a => <div className="quest-award-item" key={a.slug}><span className="quest-award-label">🏆 Достижение!</span><strong>{a.title}</strong><small>{a.description}</small></div>)}</div>}
    {interaction === 'npc' && location && (location.slug === 'narrator' ? <MentorConversation api={api} location={location} quests={quests} story={story} onStory={applyStory} onAwards={showAwards} onOpenProfile={() => { setInteraction(null); setPhoneProfile(true); setPhone(true) }} onQuestionnaire={() => { setInteraction(null); openQuestionnaire() }} close={() => setInteraction(null)} /> : <QuestConversation api={api} quests={quests.filter(q => q.location_slug === location.slug && q.gameplay)} location={location} userId={user.id} onAwards={showAwards} reload={reloadQuests} close={() => setInteraction(null)} />)}
    {interaction && interaction !== 'npc' && <QuestInteraction key={`${building?.slug}:${interaction}:${workQuest?.id}`} api={api} quest={workQuest} alternatives={workQuests} selectQuest={setWorkQuestId} target={interaction} userId={user.id} onAwards={showAwards} reload={reloadQuests} close={() => setInteraction(null)} />}
    {dialogue && location && <Dialogue location={location} onClose={() => { setDialogue(false); shell.current?.focus() }} /> }
    {mentorStep !== null && location && <MentorIntro location={location} step={mentorStep} onStep={setMentorStep} onComplete={async () => { const state = await api.completeGameIntro(); onOnboardingComplete({ ...user, intro_completed: true }); setMentorStep(null); setQuestionnaireOffer(true); applyStory(state); savePosition('narrator', playerPosition.current, true) }} />}
    {questionnaireOffer && location && <Dialogue location={location} onClose={() => setQuestionnaireOffer(false)} scene={{ text: 'Хочешь немного разобраться, какие задачи тебя цепляют? Это короткое знакомство, его можно пройти позже.', emotion: 'friendly', choices: [{ text: 'Давай', select: () => { setQuestionnaireOffer(false); openQuestionnaire() } }, { text: 'Чуть позже', select: () => setQuestionnaireOffer(false) }, { text: 'Я пока осмотрюсь', select: () => setQuestionnaireOffer(false) }] }} />}
    {questionnaire && <Questionnaire api={api} initialView={questionnaire} onOpenProfile={() => { setQuestionnaire(null); setQuestionnaireRevision(v => v + 1); setPhoneProfile(true); setPhone(true) }} onClose={() => { setQuestionnaire(null); setQuestionnaireRevision(v => v + 1); if (!phone) shell.current?.focus() }} />}
    <div className={`iris-transition iris-${transition}`} aria-hidden="true" />
    {transition === 'loading' && <div className="loading-card" role="status">Новая локация готовится… <small>Совет: хороший лог часто честнее воспоминаний о том, «как всё работало вчера».</small><img className="loading-spinner" src="/content/loading-spinner.svg" alt="" /></div>}
  </section>
}


function HelpScreen() { return <main className="content"><section className="panel"><h1>Помощь</h1><p>Это прогулка по IT-кампусу: разговаривайте с мастерами и выбирайте темы без правильных ответов или оценок.</p><ul className="event-list"><li><strong>WASD / стрелки</strong><p>Движение по доступным дорожкам.</p></li><li><strong>E</strong><p>Войти в корпус, поговорить с мастером или выйти в хаб.</p></li><li><strong>Fullscreen</strong><p>Кнопка «На весь экран» разворачивает игровое окно; выход — Esc.</p></li></ul></section></main> }

const mentorIntro = [
  { text: 'Привет. Добро пожаловать. Здесь мы обычно не спрашиваем, кем ты видишь себя через пять лет. У нас даже календарь от таких вопросов закрывается.', emotion: 'friendly' as const, choices: ['Звучит уже неплохо.', 'А что тогда будем делать?'] },
  { text: 'Дадим тебе попробовать настоящие, только немного упрощённые задачи. Не экзамен и не ловушка: если что-то не выйдет, мир не рухнет. Максимум — серверная драматично мигнёт.', emotion: 'thinking' as const, choices: ['А как поймём, что мне подходит?'] },
  { text: 'По тому, что ты делаешь и к чему возвращаешься. Backend — про то, что работает за кулисами; Frontend — про интерфейсы; аналитика — про вопросы к данным. Пока без лекции на сорок слайдов, обещаю.', emotion: 'friendly' as const, choices: ['То есть профессию тест не угадывает?'] },
  { text: 'Именно. Профиль опирается на твои ответы в опросе и впечатления от заданий. Делиться ими можно по желанию. Пробуй, ошибайся, проси подсказки и меняй направление, если захочешь.', emotion: 'thinking' as const, choices: ['Что делать дальше?'] },
  { text: 'Загляни в любой корпус. Там наставник предложит дело. Ещё его можно взять в «Задачах» на телефоне. Открой телефон клавишей Tab или кнопкой справа внизу.', emotion: 'friendly' as const, choices: ['Пойду посмотрю.'] },
]

function MentorIntro({ location, step, onStep, onComplete }: { location: NonNullable<ReturnType<typeof locationFor>>, step: number, onStep: (step: number | null) => void, onComplete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const line = mentorIntro[step]
  const finishWithReply = async () => {
    if (step < mentorIntro.length - 1) { setReply(null); onStep(step + 1); return }
    setBusy(true); setError('')
    try { await onComplete() } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }
  if (reply !== null) return <Dialogue location={location} onClose={() => {}} scene={{ text: reply, speaker: 'player', busy, error, choices: [], advance: finishWithReply }} />
  return <Dialogue location={location} onClose={() => {}} scene={{ text: line.text, emotion: line.emotion, busy, error, choices: line.choices.map(text => ({ text, select: () => setReply(text) })) }} />
}

function MentorConversation({ api, location, story, onStory, close, onQuestionnaire, onOpenProfile }: { api: ApiClient, location: NonNullable<ReturnType<typeof locationFor>>, quests: Quest[], story: { final_quest_unlocked: boolean, final_quest_completed: boolean } | null, onStory: (state: { final_quest_unlocked: boolean, final_quest_completed: boolean }) => void, onAwards: (items: Achievement[]) => void, close: () => void, onQuestionnaire: () => void, onOpenProfile: () => void }) {
  const [answer, setAnswer] = useState<string | null>(null)
  const [finalStage, setFinalStage] = useState(false)
  const [finalReply, setFinalReply] = useState<string | null>(null)
  const [finalDone, setFinalDone] = useState(false)
  const [greeted, setGreeted] = useState(false)
  const [greetingReply, setGreetingReply] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const topics = [
    ['Что это вообще за место?', 'Кампус-песочница. Тут дают попробовать работу разных IT-команд без собеседования и без вопроса про пять лет.'],
    ['Что мне сейчас делать?', 'Загляни в любой корпус и спроси наставника, какое дело можно взять. Все доступные дела есть и в «Задачах» на телефоне.'],
    ['Как выбрать направление?', 'Не выбирай навсегда. Возьми задачу, которая зацепила, и посмотри, хочется ли продолжить. Это надёжнее гадания по кофейной гуще.'],
    ['Что такое Backend?', 'Внутренняя кухня: данные, правила и сервисы. Если интерфейс — витрина, backend следит, чтобы за ней не жил один картон.'],
    ['Что такое Frontend?', 'То, с чем человек взаимодействует на экране. Хороший frontend делает сложное понятным и не прячет кнопку в кустах.'],
    ['Чем занимается аналитик?', 'Задаёт данным правильные вопросы и проверяет, не врёт ли красивый график. Графики умеют быть очень убедительными.'],
    ['Где посмотреть задания?', 'В телефоне, приложение «Задачи». Я специально не пересказываю список — телефон хотя бы не забывает названия.'],
    ['Как работает мой профиль?', 'В нём видно, какие задания ты пробовал. Если захочешь, добавь впечатления о них или ответь на вопросы опроса. Подробности есть в приложении «Профиль» на телефоне.'],
    ['Можно ли ошибаться?', 'Нужно. Ошибка — это наблюдение, иногда просто с очень громким интерфейсом.'],
  ] as const
  if (!greeted) {
    if (greetingReply) return <Dialogue location={location} onClose={close} scene={{ text: greetingReply, speaker: 'player', choices: [], advance: () => setGreeted(true) }} />
    return <Dialogue location={location} onClose={close} scene={{ text: 'Привет. Осваиваешься?', emotion: 'friendly', canExit: true, choices: [{ text: 'Понемногу. Что здесь можно попробовать?', select: () => setGreetingReply('Понемногу. Что здесь можно попробовать?') }, { text: 'Осваиваюсь. Есть совет новичку?', select: () => setGreetingReply('Осваиваюсь. Есть совет новичку?') }] }} />
  }
  if (greetingReply) return <Dialogue location={location} onClose={close} scene={{ text: 'Хорошее начало. Здесь не нужно выбирать профессию навсегда — лучше попробовать и посмотреть, что зацепит.', emotion: 'thinking', canExit: true, choices: [{ text: 'Покажи темы', select: () => setGreetingReply(null) }] }} />
  if (finalDone) return <Dialogue location={location} onClose={close} scene={{ text: 'Когда захочешь продолжить, открой «Что попробовать дальше» в профиле.', emotion: 'friendly', choices: [{ text: 'Открыть профиль', select: onOpenProfile }, { text: 'Вернуться в кампус', select: close }] }} />
  if (finalStage && story?.final_quest_unlocked && !story.final_quest_completed) {
    if (!finalReply) return <Dialogue location={location} onClose={close} scene={{ text: 'Ну что, как тебе кампус?', emotion: 'friendly', choices: [
      { text: 'Кажется, нашёл своё', select: () => setFinalReply('Здорово! Попробуй углубиться в занятие, которое зацепило.') },
      { text: 'Мне понравилось несколько задач', select: () => setFinalReply('Узнай, как устроена работа в направлениях, которые тебе понравились.') },
      { text: 'Пока не знаю', select: () => setFinalReply('Это нормально. Дай себе время и продолжай исследовать.') },
      { text: 'Меня кое-что удивило', select: () => setFinalReply('Можно узнать больше о профессии, которая тебя удивила.') },
    ] }} />
    return <Dialogue location={location} onClose={close} scene={{ text: `${finalReply} Твой следующий шаг в разделе «Что попробовать дальше» в профиле на телефоне.`, emotion: 'friendly', error, busy, choices: [{ text: 'Завершить разговор', select: () => { setBusy(true); setError(''); void api.completeFinalQuest().then(state => { setFinalDone(true); onStory(state); setBusy(false) }).catch(e => { setError(errorMessage(e)); setBusy(false) }) } }] }} />
  }
  if (answer) return <Dialogue location={location} onClose={close} onBack={() => setAnswer(null)} scene={{ text: answer, emotion: 'thinking', choices: [{ text: 'Ещё вопрос', select: () => setAnswer(null) }, ...(story?.final_quest_unlocked && !story.final_quest_completed ? [{ text: 'Подвести итоги путешествия', select: () => setFinalStage(true) }] : []), { text: 'До встречи', select: close }] }} />
  return <Dialogue location={location} onClose={close} scene={{ text: 'Ну что, куда сегодня заглянем? Вопросы принимаются, но ответы будут короче моей очереди на кофе.', emotion: 'friendly', canExit: true, choices: [...(story?.final_quest_unlocked && !story.final_quest_completed ? [{ text: 'Подвести итоги', select: () => setFinalStage(true) }] : []), { text: 'Опрос об интересах', select: onQuestionnaire }, ...topics.map(([q, a]) => ({ text: q, select: () => setAnswer(a) }))] }} />
}

function ProfileScreen({ api, compact = false }: { api: ApiClient, compact?: boolean }) {
  const [profile, setProfile] = useState<ActivityProfile | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<number | null>(null)
  async function reload() { const result = await api.activityProfile(); setProfile(result); setError('') }
  useEffect(() => { let live = true; api.activityProfile().then(p => { if (live) setProfile(p) }).catch(e => { if (live) setError(errorMessage(e)) }); return () => { live = false } }, [api, revision])
  return <main className="content"><div className="page-heading"><h1>{compact ? 'Интересы' : 'Профиль интересов'}</h1><p>Наблюдения и идеи для следующей пробы.</p></div>
    {error ? <LoadState error={error} retry={() => { setError(''); setRevision(v => v + 1) }} /> : !profile ? <p>Загружаем профиль…</p> : <>{profile.career_profile ? <CareerProfile profile={profile.career_profile} openQuest={openQuestFromProfile} /> : <ActivitySummary profile={profile} openQuest={openQuestFromProfile} />}<details className="panel"><summary>История проб</summary>{(profile.history ?? []).map(item => <article key={item.quest_id}><h3>{item.title}</h3><p>{item.reflection ? ({ repeat: 'Хочу повторить', unsure: 'Пока не знаю', not_mine: 'Это не моё' }[item.reflection.response]) : 'Впечатление ещё не сохранено'}{item.reflection?.activity_code && `: ${item.activities.find(a => a.code === item.reflection?.activity_code)?.label ?? activityLabel(item.reflection.activity_code)}`}</p>{item.legacy_reaction && <p>Ответ наставнику: {({ more: 'Хочется продолжить', interesting: 'Было интересно', 'not-mine': 'Пока не моё', enough: 'На сегодня достаточно' } as Record<string, string>)[item.legacy_reaction] ?? item.legacy_reaction}</p>}{editing === item.quest_id ? profile.career_profile ? <ActivityReflectionV2 api={api} item={item} existing={profile.career_profile.reflections} existingRepeat={profile.career_profile.repeat?.[item.quest_id] ?? null} onSaved={reload} onClose={() => setEditing(null)} /> : <ActivityReflection api={api} item={item} onSaved={reload} onClose={() => setEditing(null)} /> : item.published && item.activities.length > 0 && <button type="button" onClick={() => setEditing(item.quest_id)}>{item.reflection || profile.career_profile?.reflections.some(rating => rating.quest_id === item.quest_id && rating.rating !== null) ? 'Изменить впечатление' : 'Отметить впечатление'}</button>}</article>)}</details></>}
  </main>
}

function ResultsScreen({ api, compact = false }: { api: ApiClient, compact?: boolean }) {
  const [data, setData] = useState<{ profile: ActivityProfile, achievements: Achievement[], scenarios: Scenario[] } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => { let live = true; Promise.all([api.activityProfile(), api.achievements(), api.scenarios()]).then(([profile, achievements, scenarios]) => { if (live) setData({ profile, achievements, scenarios }) }).catch(e => { if (live) setError(errorMessage(e)) }); return () => { live = false } }, [api, revision])
  return <main className="content"><div className="page-heading"><h1>{compact ? 'Отчёт' : 'Результаты'}</h1><p>Твои пробы и достижения.</p></div>
    {error ? <LoadState error={error} retry={() => { setError(''); setRevision(v => v + 1) }} /> : !data ? <p>Загружаем результаты…</p> : <>{data.profile.career_profile ? <CareerProfile profile={data.profile.career_profile} openQuest={openQuestFromProfile} /> : <ActivitySummary profile={data.profile} openQuest={openQuestFromProfile} />}<section className="panel"><h2>История прохождений</h2><p>Старые сценарии: {data.scenarios.filter(item => item.state === 'completed').length} из {data.scenarios.length}</p>{(data.profile.history ?? []).map(item => <p key={item.quest_id}>{item.title}: {questStatus(item.status)}</p>)}</section><section className="panel"><h2>Достижения</h2>{data.achievements.length ? data.achievements.map(item => <p key={item.slug}><strong>{item.title}</strong> — {item.description}</p>) : <p>Пока нет достижений.</p>}</section></>}
  </main>
}

function parseObject(value: string, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(value)
  if (!parsed || Array.isArray(parsed) || typeof parsed !== 'object') throw new Error(`${label} должен быть JSON-объектом.`)
  return parsed as Record<string, unknown>
}

const emptyTaskForm = { title: '', content: '{\n  "prompt": "",\n  "options": []\n}', validation: '{\n  "correct": ""\n}', correct_explanation: '', incorrect_explanation: '' }

function AdminScreen({ api }: { api: ApiClient }) {
  const [data, setData] = useState<{ directions: Direction[], scenarios: AdminScenario[] } | null>(null)
  const [selected, setSelected] = useState<number | null>(null)
  const [tasks, setTasks] = useState<AdminTask[]>([])
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  const [scenarioForm, setScenarioForm] = useState<AdminScenarioInput>({ direction_id: 0, slug: '', title: '', description: '' })
  const [editingScenario, setEditingScenario] = useState<number | null>(null)
  const [taskForm, setTaskForm] = useState(emptyTaskForm)
  const [editingTask, setEditingTask] = useState<number | null>(null)
  useEffect(() => {
    let active = true
    Promise.all([api.adminDirections(), api.adminScenarios()]).then(([directions, scenarios]) => {
      if (active) { setData({ directions, scenarios }); setScenarioForm((current) => ({ ...current, direction_id: current.direction_id || directions[0]?.id || 0 })) }
    }).catch((cause) => { if (active) setError(errorMessage(cause)) })
    return () => { active = false }
  }, [api, revision])
  useEffect(() => {
    setTasks([])
    if (selected === null) return
    let active = true
    api.adminTasks(selected).then(items => { if (active) setTasks(items) }).catch(cause => { if (active) setError(errorMessage(cause)) })
    return () => { active = false }
  }, [api, selected, revision])
  const reload = () => setRevision((value) => value + 1)
  async function createScenario(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); setError('')
    try { if (editingScenario === null) await api.createAdminScenario(scenarioForm); else await api.updateAdminScenario(editingScenario, scenarioForm); setEditingScenario(null); setScenarioForm((current) => ({ ...current, slug: '', title: '', description: '' })); reload() } catch (cause) { setError(errorMessage(cause)) }
  }
  async function createTask(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); if (selected === null) return; setError('')
    try {
      const input: AdminTaskInput = { kind: 'choice', title: taskForm.title, content: parseObject(taskForm.content, 'Контент'), validation_config: parseObject(taskForm.validation, 'Конфигурация проверки'), correct_explanation: taskForm.correct_explanation, incorrect_explanation: taskForm.incorrect_explanation }
      if (editingTask === null) await api.createAdminTask(selected, input); else await api.updateAdminTask(editingTask, input); setEditingTask(null); setTaskForm((current) => ({ ...current, title: '', correct_explanation: '', incorrect_explanation: '' })); reload()
    } catch (cause) { setError(errorMessage(cause)) }
  }
  if (error && !data) return <main className="content"><LoadState error={error} retry={() => { setError(''); reload() }} /></main>
  return <main className="content admin-page">
    <div className="page-heading"><span className="eyebrow">Контент</span><h1>Администрирование</h1><p>Управляйте сценариями и заданиями существующего типа choice. Права проверяет сервер.</p></div>
    {error && <p className="error" role="alert">{error}</p>}
    {!data ? <p>Загружаем контент…</p> : <>
      <section className="panel"><h2>{editingScenario === null ? 'Новый сценарий' : 'Редактирование сценария'}</h2><form className="admin-form" onSubmit={createScenario}>
        <label>Направление<select required value={scenarioForm.direction_id} onChange={(event) => setScenarioForm({ ...scenarioForm, direction_id: Number(event.target.value) })}>{data.directions.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select></label>
        <label>Slug<input required value={scenarioForm.slug} onChange={(event) => setScenarioForm({ ...scenarioForm, slug: event.target.value })} /></label>
        <label>Название<input required value={scenarioForm.title} onChange={(event) => setScenarioForm({ ...scenarioForm, title: event.target.value })} /></label>
        <label>Описание<textarea required value={scenarioForm.description} onChange={(event) => setScenarioForm({ ...scenarioForm, description: event.target.value })} /></label>
        <button className="primary" type="submit" disabled={!scenarioForm.direction_id}>{editingScenario === null ? 'Создать сценарий' : 'Сохранить сценарий'}</button>
      </form></section>
      <section className="panel"><h2>Сценарии</h2><ul className="event-list admin-list">{data.scenarios.map((item) => <li key={item.id}>
        <strong>{item.title}</strong><p>{item.description}</p><div className="admin-actions">
          <button type="button" onClick={() => {
            if (item.id === selected) return
            setSelected(item.id)
            setTasks([])
            setEditingTask(null)
            setTaskForm(emptyTaskForm)
          }}>Задания</button>
          <button type="button" onClick={() => { setEditingScenario(item.id); setScenarioForm({ direction_id: item.direction_id, slug: item.slug, title: item.title, description: item.description }) }}>Изменить</button>
          <button type="button" onClick={async () => { try { await api.setAdminScenarioPublication(item.id, !item.is_published); reload() } catch (cause) { setError(errorMessage(cause)) } }}>{item.is_published ? 'Снять с публикации' : 'Опубликовать'}</button>
          <button type="button" onClick={async () => { try { await api.deleteAdminScenario(item.id); if (selected === item.id) setSelected(null); reload() } catch (cause) { setError(errorMessage(cause)) } }}>Удалить</button>
        </div>
      </li>)}</ul></section>
      {selected !== null && <section className="panel"><h2>Задания сценария</h2><form className="admin-form" onSubmit={createTask}>
        <label>Название<input required value={taskForm.title} onChange={(event) => setTaskForm({ ...taskForm, title: event.target.value })} /></label>
        <label>Контент JSON<textarea required value={taskForm.content} onChange={(event) => setTaskForm({ ...taskForm, content: event.target.value })} /></label>
        <label>Проверка JSON<textarea required value={taskForm.validation} onChange={(event) => setTaskForm({ ...taskForm, validation: event.target.value })} /></label>
        <label>Объяснение верного ответа<textarea required value={taskForm.correct_explanation} onChange={(event) => setTaskForm({ ...taskForm, correct_explanation: event.target.value })} /></label>
        <label>Объяснение неверного ответа<textarea required value={taskForm.incorrect_explanation} onChange={(event) => setTaskForm({ ...taskForm, incorrect_explanation: event.target.value })} /></label>
        <button className="primary" type="submit">{editingTask === null ? 'Добавить choice-задание' : 'Сохранить задание'}</button>
      </form><ul className="event-list admin-list">{tasks.map((item) => <li key={item.id}>
        <strong>{item.title}</strong><p>{item.is_published ? 'Опубликовано' : 'Черновик'}</p><div className="admin-actions">
          <button type="button" onClick={() => { setEditingTask(item.id); setTaskForm({ title: item.title, content: JSON.stringify(item.content, null, 2), validation: JSON.stringify(item.validation_config, null, 2), correct_explanation: item.correct_explanation, incorrect_explanation: item.incorrect_explanation }) }}>Изменить</button>
          <button type="button" onClick={async () => { try { await api.setAdminTaskPublication(item.id, !item.is_published); reload() } catch (cause) { setError(errorMessage(cause)) } }}>{item.is_published ? 'Снять с публикации' : 'Опубликовать'}</button>
          <button type="button" onClick={async () => { try { await api.deleteAdminTask(item.id); reload() } catch (cause) { setError(errorMessage(cause)) } }}>Удалить</button>
        </div>
      </li>)}</ul></section>}
    </>}
  </main>
}

export default App
