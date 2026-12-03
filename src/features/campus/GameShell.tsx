import { Questionnaire } from '../questionnaire/Questionnaire'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Achievement, ApiClient, Direction, Quest, QuestionnaireView, User } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'
import { currentRoute, navigate } from '../../shared/navigation/hashRoutes'
import { GameCanvas } from './world/GameCanvas'
import { CampusCanvas } from './world/CampusCanvas'
import { WorldControls } from './WorldControls'
import { Dialogue } from './Dialogue'
import { MentorConversation, MentorIntro } from './MentorDialogue'
import { returnPosition, type CampusEntry, type CampusPosition } from './world/campusReturn'
import { CampusPhone } from '../campus-os/CampusPhone'
import { ProfileScreen } from '../profile/ProfileScreen'
import { ResultsScreen } from '../profile/ResultsScreen'
import { QuestConversation, QuestInteraction } from '../quests/QuestInteraction'
import { locationFor, mainBuilding } from './world/world'

export function GameShell({ api, user, onOnboardingComplete, logout, directions, initialBuildingId, firstVisit, active }: { api: ApiClient, user: User, onOnboardingComplete: (user: User) => void, logout: () => void, directions: Direction[], initialBuildingId: number | 'main' | null, firstVisit: boolean, active: boolean }) {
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
