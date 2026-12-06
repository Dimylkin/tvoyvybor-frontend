import { useEffect, useRef, useState } from 'react'
import type { ActivityProfile, ApiClient, Quest, QuestionnaireState, QuestionnaireView } from '../../shared/api/client'
import { ActivityReflectionV2 } from './ActivityReflectionV2'
import { ActivitySummary } from './ActivitySummary'
import { CareerProfile } from './CareerProfile'
import { activityLabel, questStatus } from './activityLabels'

const responses = { repeat: 'Хочу повторить', unsure: 'Пока не знаю', not_mine: 'Это не моё' }
const reactions: Record<string, string> = { more: 'Хочется продолжить', interesting: 'Было интересно', 'not-mine': 'Пока не моё', enough: 'На сегодня достаточно' }
const reasons: Record<string, string> = { difficulty: 'сложность', knowledge: 'не хватило знаний', interface: 'интерфейс', activity: 'само действие', other: 'другое' }

function ProfileHistory({ quests, profile, api, reload }: {
  quests: Quest[], profile: ActivityProfile, api?: ApiClient, reload?: () => Promise<void>,
}) {
  const [editing, setEditing] = useState<number | null>(null)
  const lastEdited = useRef<number | null>(null)
  const historyPanel = useRef<HTMLDivElement>(null)
  const editor = useRef<HTMLDivElement>(null)
  const history = profile.history ?? []
  const selected = history.find(item => item.quest_id === editing)
  const career = profile.career_profile

  useEffect(() => {
    if (editing !== null) editor.current?.focus()
    else if (lastEdited.current !== null) historyPanel.current?.querySelector<HTMLButtonElement>(`button[data-quest-id="${lastEdited.current}"]`)?.focus()
  }, [editing])

  if (selected && api && reload) return <div ref={editor} tabIndex={-1}>
    <ActivityReflectionV2 api={api} item={selected} existing={career?.reflections}
      existingRepeat={career?.repeat?.[selected.quest_id] ?? null} onSaved={reload}
      onClose={() => { lastEdited.current = selected.quest_id; setEditing(null) }} />
  </div>

  const available = quests.filter(quest => quest.gameplay)
  const started = available.filter(quest => quest.accepted_at)
  const completed = available.filter(quest => quest.status === 'completed')
  return <div className="phone-profile-history" ref={historyPanel}>
    {career && <h3>История проб и статистика</h3>}
    <article className="phone-card">
      <h3>Общий прогресс</h3>
      <strong>{completed.length} из {available.length} ситуаций завершено</strong>
      <progress aria-label="Общий прогресс" value={completed.length} max={Math.max(1, available.length)} />
      <p>{started.length} начато · {Math.floor(started.reduce((sum, quest) => sum + (quest.gameplay?.state.active_seconds ?? 0), 0) / 60)} мин · {started.reduce((sum, quest) => sum + (quest.gameplay?.state.attempts ?? 0), 0)} попыток</p>
    </article>
    {!history.length && <p>Здесь появятся первые занятия после начала заданий.</p>}
    {history.map(item => {
      const ratings = career?.reflections.filter(rating => rating.quest_id === item.quest_id && rating.rating !== null) ?? []
      const repeat = career?.repeat?.[item.quest_id]
      const gameplay = quests.find(quest => quest.id === item.quest_id)?.gameplay?.state
      const activityName = (code: string) => item.activities.find(activity => activity.code === code)?.label ?? activityLabel(code)
      const reflection = item.reflection
      const hasImpression = !!reflection || !!ratings.length || repeat !== undefined
      return <article className="phone-card" key={item.quest_id}>
        <strong>{item.title}</strong><p>{questStatus(item.status)}</p>
        {reflection && <p>{responses[reflection.response]}{reflection.activity_code ? `: ${activityName(reflection.activity_code)}` : ''}</p>}
        {item.legacy_reaction && <p>Ответ наставнику: {reactions[item.legacy_reaction] ?? item.legacy_reaction}</p>}
        {!hasImpression && <p>Впечатление ещё не сохранено</p>}
        {ratings.map(rating => <p key={rating.code}>{activityName(rating.code)}: {rating.rating === 'unable' ? 'Не могу оценить' : `${rating.rating} / 5`}{rating.reason ? ` · ${reasons[rating.reason] ?? rating.reason}` : ''}</p>)}
        {repeat !== undefined && <p>{repeat ? 'Хочется попробовать похожее задание' : 'Похожее задание пробовать не хочется'}</p>}
        {gameplay && <small>Попыток: {gameplay.attempts} · Подсказок: {gameplay.hints} · {Math.floor((gameplay.active_seconds ?? 0) / 60)} мин</small>}
        {item.published && item.activities.length > 0 && api && reload && <div className="phone-history-actions">
          <button type="button" data-quest-id={item.quest_id} onClick={() => setEditing(item.quest_id)}>
            {hasImpression ? 'Изменить впечатление' : 'Отметить впечатление'}
          </button>
        </div>}
      </article>
    })}
  </div>
}

export function QuestProfile({ quests, activityProfile, api, reloadProfile, openQuest, openSurvey, profileRevision = 0, suspended = false }: {
  quests: Quest[], activityProfile?: ActivityProfile | null, api?: ApiClient, reloadProfile?: () => Promise<void>,
  openQuest?: (id: number) => void, openSurvey?: (view: QuestionnaireView) => void, profileRevision?: number, suspended?: boolean,
}) {
  const [survey, setSurvey] = useState<QuestionnaireState | null>(null)
  const [surveyError, setSurveyError] = useState(false)
  const [surveyRetry, setSurveyRetry] = useState(0)
  useEffect(() => {
    if (!api || !openSurvey || suspended || typeof api.questionnaireCapabilities !== 'function') return
    let active = true
    setSurveyError(false)
    api.questionnaireCapabilities()
      .then(({ latest_catalog_version }) => api.questionnaireState(latest_catalog_version))
      .then(state => { if (active) setSurvey(state) })
      .catch(() => { if (active) setSurveyError(true) })
    return () => { active = false }
  }, [api, openSurvey, profileRevision, suspended, surveyRetry])

  if (!activityProfile) return <p role="status">Загружаем профиль…</p>
  const history = <ProfileHistory quests={quests} profile={activityProfile} api={api} reload={reloadProfile} />
  if (activityProfile.career_profile) return <CareerProfile profile={activityProfile.career_profile} openQuest={openQuest}
    survey={survey} surveyError={surveyError} retrySurvey={() => setSurveyRetry(value => value + 1)} openSurvey={openSurvey} history={history} />

  return <><ActivitySummary profile={activityProfile} openQuest={openQuest} />
    {!activityProfile.insights && <><h3>Чему уделить время</h3>{activityProfile.groups.map(group => <p key={group.code}>{group.name}</p>)}{activityProfile.learning.map(item => <p key={item.title}>{item.title}</p>)}</>}
    <details className="phone-profile-history"><summary>История проб и статистика</summary>{history}</details>
  </>
}
