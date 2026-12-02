import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { CareerComparison, CareerContext, CareerDirection, CareerObservation, CareerProfile as Profile, CareerQuestionEvidence, QuestionnaireState, QuestionnaireView } from '../api'
import { activityLabel, careerTraitLabels as labels } from './activityLabels'
import './career-profile.css'

const contextLabels: Record<string, string> = { B: 'Серверная логика', F: 'Интерфейс', D: 'Данные', R: 'Требования' }
const signalLabels: Record<CareerContext['label'], string> = {
  positive: 'есть интерес',
  weak: 'слабый интерес',
  mixed: 'смешанные ответы',
  relative: 'в этих ситуациях ближе другая задача',
  insufficient: 'пока недостаточно ответов',
}
const isFirstImpression = (context: CareerContext) => context.label === 'positive' && !!context.high_questions?.length && !context.positive_questions?.length
const comparisonLabels: Record<CareerComparison, string> = {
  aligned: 'Опрос и задания понравились похоже.',
  divergent: 'На практике тебе понравилось другое.',
  mixed: 'Впечатления различаются.',
  insufficient: 'Для сравнения пока недостаточно данных.',
}
const evidenceLabels: Record<CareerQuestionEvidence['format'], string> = {
  bipolar: 'Выбор между занятиями',
  choice: 'Выбор действия',
  scale: 'Оценка занятия',
}
const basisLabels: Record<string, string> = {
  questionnaire: 'По ответам опроса.',
  first_impression: 'По первым впечатлениям от одной пробы.',
  practice: 'По впечатлениям от разных проб.',
  combined: 'По ответам опроса и практическим впечатлениям.',
}
const reasons: Record<string, string> = { difficulty: 'сложность', knowledge: 'не хватило знаний', interface: 'интерфейс', activity: 'само действие', other: 'другое' }
const groups: [string, string[]][] = [
  ['С чем тебе нравится работать', ['code', 'systems', 'interfaces', 'data', 'people', 'requirements']],
  ['Что тебе нравится делать', ['creation', 'analysis', 'investigation', 'fixing', 'testing', 'improvement', 'structuring', 'needs', 'visualization', 'user_research']],
  ['Как тебе нравится работать', ['independent', 'collaboration', 'experiment', 'organization', 'planning', 'systemic', 'feedback', 'logical', 'creative', 'details', 'patterns']],
]

function QuestionEvidence({ evidence }: { evidence: CareerQuestionEvidence[] }) {
  return <ul>{evidence.map(question => <li key={question.question_id}>
    <strong>{question.title}</strong>
    {question.text !== question.title && <p>{question.text}</p>}
    <p>{evidenceLabels[question.format]} — {question.response}.</p>
  </li>)}</ul>
}

function Observation({ item }: { item: CareerObservation }) {
  return <p>
    {item.title} · {item.activity} — {item.rating} / 5.
    {item.reason && <> Повлияло: {reasons[item.reason] ?? item.reason}.</>}
    {item.questionnaire_order === 'before' && ' Опрос был раньше действия.'}
    {item.questionnaire_order === 'after' && ' Опрос был позже действия.'}
  </p>
}

function CareerCard({ card, back }: { card: Profile['careers'][number], back: () => void }) {
  return <section className="phone-card">
    <button type="button" onClick={back}>‹ К профилю</button>
    <h3>{card.title}</h3>
    <p>{card.preliminary ? 'Первые впечатления.' : card.score !== null ? 'По итогам нескольких заданий.' : 'Профессия для знакомства.'} {basisLabels[card.basis ?? '']}</p>
    <p>{card.tasks}</p>
    <p>Базовые навыки: {card.skills.join(', ')}.</p>
    <strong>Основания</strong>
    {card.evidence?.map(item => <Observation key={`${item.quest_id}:${item.activity}`} item={item} />)}
    {card.question_evidence?.length ? <QuestionEvidence evidence={card.question_evidence} /> : card.question_contexts?.map(context => <p key={context}>Ответ в ситуации «{context}».</p>)}
    <strong>Первый шаг</strong>
    <ul>{card.exercises.map(exercise => <li key={exercise}>{exercise}</li>)}</ul>
  </section>
}

function Direction({ direction, showSurvey }: { direction: CareerDirection, showSurvey: boolean }) {
  return <div className="phone-direction">
    <div><strong>{direction.title}</strong><span>{direction.score === null ? 'Практика не оценена' : `Практика: ${direction.score.toFixed(1).replace('.', ',')} / 5`}</span></div>
    {direction.score !== null && <progress max="5" value={direction.score} aria-label={`Практика: ${direction.title}`} />}
    {direction.quests
      ? <p>Завершено {direction.quests.filter(quest => quest.completed).length} из {direction.quests.length}. С оценками {direction.quests.filter(quest => quest.rated).length} из {direction.quests.length}.</p>
      : <p>Попробовано: {direction.attempted ?? 0}. Оценено: {direction.rated ?? Math.round(direction.coverage * 2)}.</p>}
    {showSurvey && Object.entries(direction.questionnaire ?? {}).map(([key, context]) => {
      const comparison = direction.comparison?.[key]
      const scaleOnly = isFirstImpression(context)
      return <div className="career-context" key={key}>
        <p>Опрос · {contextLabels[key] ?? key} — {scaleOnly ? 'первые впечатления по одной оценке' : signalLabels[context.label]}.</p>
        {comparison && <p>{comparisonLabels[comparison]}</p>}
        {!!context.evidence?.length && <details>
          <summary>Ответы об этом контексте</summary>
          <QuestionEvidence evidence={context.evidence} />
        </details>}
      </div>
    })}
    {!direction.comparison && direction.divergent && <p>{comparisonLabels.divergent}</p>}
    <details><summary>Действия и полнота практики</summary>
      {direction.quests?.filter(quest => !quest.completed || !quest.rated).map(quest => <p key={quest.id}>
        {quest.title} · {[
          !quest.completed && 'осталось завершить',
          !quest.rated && 'пока нет оценки действий',
        ].filter(Boolean).join(', ')}.
      </p>)}
      {direction.trials?.filter(trial => trial.has_main_rating === false).map(trial => {
        const titles = direction.quests?.filter(quest => quest.kind === trial.kind).map(quest => quest.title) ?? []
        return titles.length > 0 && <p key={trial.kind}>
          {titles.join(', ')} · нужна оценка основного действия ({trial.main_actions?.map(activityLabel).join(' или ')}).
        </p>
      })}
      {direction.trials?.flatMap(trial => trial.observations).map(item => <Observation key={`${item.quest_id}:${item.activity}`} item={item} />)}
      {direction.uneven && <p>Впечатления от действий или проб различаются.</p>}
      {direction.repeat_support && <p>Положительное впечатление подкреплено желанием повторить пробу.</p>}
      {direction.mixed_repeat && <p>Оценка и желание повторить дают смешанное впечатление.</p>}
      {direction.sufficient === false && <p>Для сравнения нужны оценки основных действий обоих типов и не менее трёх оценок.</p>}
    </details>
  </div>
}

type Trait = {
  name: string
  questionIds: Set<string>
  absolute: [string, NonNullable<Profile['survey_results']>['absolute'][string]][]
  value: Profile['traits'][string] | undefined
}

function surveyContexts(profile: Profile) {
  return profile.survey_contexts ?? Object.assign({}, ...profile.directions.map(direction => direction.questionnaire ?? {})) as Record<string, CareerContext>
}

function surveySummary(profile: Profile) {
  return Object.entries(surveyContexts(profile))
    .filter(([, context]) => context.label !== 'insufficient' || !!context.low_questions?.length)
}

function traitGroups(profile: Profile) {
  return groups.map(([title, names]) => ({
    title,
    traits: names.flatMap(name => {
      const value = profile.traits[name]
      const questionIds = new Set([
        ...(profile.survey_results?.comparative[name]?.evidence.filter(item => item.value > 0).map(item => item.question_id) ?? []),
        ...(profile.survey_results?.choices[name] ?? []),
      ])
      const absolute = Object.entries(profile.survey_results?.absolute ?? {}).filter(([, item]) => item.signals.includes(name))
      if (!value && !questionIds.size && !absolute.length) return []
      return [{ name, questionIds, absolute, value }]
    }),
  }))
}

function InterestDetail({ trait, contexts, back }: { trait: Trait, contexts: Record<string, CareerContext>, back: () => void }) {
  const { name, questionIds, absolute, value } = trait
  const ids = new Set([...questionIds, ...absolute.map(([id]) => id)])
  const evidence = new Map(Object.values(contexts).flatMap(context => context.evidence ?? [])
    .filter(item => ids.has(item.question_id)).map(item => [item.question_id, item]))
  return <section className="career-panel">
    <button className="career-back" type="button" onClick={back}>‹ Все интересы</button>
    <h3>{labels[name]}</h3>
    {ids.size === 1 && <p>Первые впечатления по одному ответу.</p>}
    {questionIds.size > 0 && <p>Ты выбирал это занятие в опросе. Ответов: {questionIds.size}.</p>}
    {absolute.map(([id, item]) => <p key={id}>Оценка занятия в опросе: {item.value} / 5.</p>)}
    {value?.questionnaire != null && <p>Предыдущая версия опроса: {value.questionnaire.toFixed(1)} / 5.</p>}
    {value?.game != null && <p>Практика: {value.game.toFixed(1)} / 5.</p>}
    {value?.divergent && <p>Ответ и игровой опыт различаются.</p>}
    {evidence.size > 0 && <QuestionEvidence evidence={[...evidence.values()]} />}
    {value?.evidence.map(item => <Observation key={`${item.quest_id}:${item.activity}`} item={item} />)}
  </section>
}

const headlineByConclusion: Record<string, [string, string]> = {
  empty: ['Пока без ориентира', 'Начни с задания или знакомства с интересами.'],
  local: ['Первые впечатления', 'Попробуй другие задания, чтобы сравнить впечатления.'],
  survey: ['Первые интересы', 'Это ориентир по ответам. Практика поможет его уточнить.'],
  weak: ['Пока мало что зацепило', 'Оценённые действия вызвали мало интереса. Можно попробовать другой формат.'],
  no_clear_direction: ['Несколько вариантов', 'Пока ни одно направление явно не выделяется.'],
}

const directionTones: Record<string, string> = { backend: 'systems', frontend: 'design', analytics: 'insight' }
const fmtScore = (score: number) => score.toFixed(1).replace('.', ',')

type SurveyPanelProps = {
  profile: Profile
  state?: QuestionnaireState | null
  error?: boolean
  retry?: () => void
  open?: (view: QuestionnaireView) => void
}
function SurveyPanel({ profile, state, error, retry, open }: SurveyPanelProps) {
  const inProgress = state?.status === 'in_progress'
  const completed = (state ? !!state.last_completed || state.status === 'completed' : !!profile.survey_available)
  const contexts = completed ? surveySummary(profile) : []
  const legacyInterests = completed && contexts.length === 0
    ? Object.entries(profile.traits).filter(([name, trait]) => labels[name] && trait.questionnaire != null && trait.questionnaire >= 4)
    : []
  return <section className="career-panel career-survey">
    <div className="career-card-top">
      <h3>Знакомство с интересами</h3>
      <span className="career-badge" data-state={inProgress ? 'progress' : completed ? 'done' : 'idle'}>
        {inProgress ? 'В процессе' : completed ? 'Пройден ✓' : state === null ? (error ? 'Недоступен' : 'Загрузка…') : 'Не пройден'}
      </span>
    </div>
    {completed && <div className="career-survey-results">
      {inProgress && <small>Результат предыдущего прохождения</small>}
      {contexts.length > 0 && <ul className="career-tags">{contexts.map(([key, context]) =>
        <li key={key} data-signal={context.label}><strong>{contextLabels[key] ?? key}</strong>
          <span>{context.label === 'insufficient' ? 'есть низкая оценка' : isFirstImpression(context) ? 'первые впечатления' : signalLabels[context.label]}</span>
        </li>)}</ul>}
      {legacyInterests.length > 0 && <ul className="career-tags">{legacyInterests.map(([name]) => <li key={name}>{labels[name]}</li>)}</ul>}
      {!contexts.length && !legacyInterests.length && <p>По ответам пока не выделился явный интерес.</p>}
    </div>}
    {error && <p role="alert">Не удалось обновить опрос. <button type="button" onClick={retry}>Повторить</button></p>}
    {open && (state || completed) && <div className="career-actions">
      {inProgress ? <button type="button" onClick={() => open('continue')}>Продолжить опрос</button>
        : !completed && <button type="button" onClick={() => open('overview')}>Пройти опрос</button>}
      {completed && <button type="button" onClick={() => open('results')}>Посмотреть результаты</button>}
      {completed && !inProgress && <button className="career-secondary" type="button" onClick={() => open('retake')}>Пройти заново</button>}
    </div>}
  </section>
}

export function CareerProfile({ profile, openQuest, survey, surveyError, retrySurvey, openSurvey, history }: {
  profile: Profile
  openQuest?: (id: number) => void
  survey?: QuestionnaireState | null
  surveyError?: boolean
  retrySurvey?: () => void
  openSurvey?: (view: QuestionnaireView) => void
  history?: ReactNode
}) {
  const [screen, setScreen] = useState<'home' | 'interests' | 'details' | 'history'>('home')
  const [selected, setSelected] = useState<{ type: 'trait' | 'career', id: string } | null>(null)
  const container = useRef<HTMLDivElement>(null)
  const previousScreen = useRef({ screen, selected })
  useEffect(() => {
    if (previousScreen.current.screen !== screen || previousScreen.current.selected !== selected) {
      container.current?.focus()
      container.current?.scrollIntoView?.({ block: 'start' })
    }
    previousScreen.current = { screen, selected }
  }, [screen, selected])

  const collections = traitGroups(profile)
  const traits = collections.flatMap(group => group.traits)
  const card = selected?.type === 'career' ? profile.careers.find(item => item.code === selected.id) : undefined
  const trait = selected?.type === 'trait' ? traits.find(item => item.name === selected.id) : undefined
  const leaders = profile.directions.filter(direction => profile.leaders.includes(direction.code))
  const leadActivities = [...new Set(leaders.flatMap(direction => direction.trials?.flatMap(trial =>
    trial.observations.filter(item => item.rating >= 4).map(item => item.activity.toLowerCase()),
  ) ?? []))].slice(0, 3)
  const [headline, summary] = headlineByConclusion[profile.conclusion ?? ''] ?? headlineByConclusion.local
  const readiness = profile.practice_readiness
  const next = profile.next_step
  const divergent = profile.directions.some(direction => direction.divergent || Object.values(direction.comparison ?? {}).includes('divergent'))
  const mixed = profile.directions.some(direction => Object.values(direction.comparison ?? {}).includes('mixed'))
  const uneven = profile.directions.some(direction => direction.uneven || direction.mixed_repeat)
  // Rank the presentation of existing traits without changing their values.
  const highlighted = [...traits].sort((a, b) => {
    const important = (item: Trait) => Number(!!item.value?.divergent) * 2 + Number((item.value?.game ?? 0) >= 4 || item.questionIds.size > 0 || item.absolute.some(([, answer]) => answer.value >= 4))
    return important(b) - important(a) || (b.value?.value ?? 0) - (a.value?.value ?? 0)
  }).slice(0, 5)
  const back = () => { setSelected(null); setScreen('home') }
  const traitButton = (item: Trait) => <button className="career-chip" type="button" key={item.name} onClick={() => {
    setScreen('interests')
    setSelected({ type: 'trait', id: item.name })
  }}>{labels[item.name]}</button>

  return <div className="career-profile" ref={container} tabIndex={-1}>
    {card ? <CareerCard card={card} back={back} />
      : trait ? <InterestDetail trait={trait} contexts={surveyContexts(profile)} back={() => setSelected(null)} />
      : screen === 'interests' ? <section className="career-panel">
        <button className="career-back" type="button" onClick={back}>‹ К профилю</button>
        <h3>Все интересы</h3>
        {collections.map(group => <section className="career-interest-group" key={group.title}>
          <h4>{group.title}</h4>
          {group.traits.length ? <div className="career-actions">{group.traits.map(traitButton)}</div> : <p>Пока нет наблюдений.</p>}
        </section>)}
      </section>
      : screen === 'history' ? <section className="career-detail-screen">
        <button className="career-back" type="button" onClick={back}>‹ К профилю</button>
        {history}
      </section>
      : screen === 'details' ? <section className="career-panel">
        <button className="career-back" type="button" onClick={back}>‹ К профилю</button>
        <h3>Подробные результаты</h3>
        {readiness && <p>Завершено {readiness.completed_quests} из {readiness.total_quests}. С оценками {readiness.rated_quests} из {readiness.total_quests}.</p>}
        {profile.directions.map(direction => <Direction key={direction.code} direction={direction} showSurvey={profile.survey_available !== false} />)}
        {Object.entries(profile.repeat ?? {}).map(([quest, repeat]) => <p key={quest}>
          {profile.directions.flatMap(direction => direction.quests ?? []).find(item => item.id === Number(quest))?.title ?? 'Проба'} · {repeat ? 'хочется повторить' : 'не хочется повторять'}.
        </p>)}
      </section> : <>
      <section className="career-panel career-hero">
        <h3>Твой карьерный ориентир</h3>
        {leaders.length ? <ul className="career-leaders">{leaders.map(direction => <li key={direction.code}>{direction.title}</li>)}</ul>
          : <strong className="career-headline">{headline}</strong>}
        <p>{leaders.length ? (leadActivities.length ? `В заданиях тебе понравилось ${leadActivities.join(', ')}.` : 'Результат по твоим впечатлениям от заданий.')
          : profile.conclusion === 'empty' && !!readiness?.completed_quests ? 'У тебя уже есть опыт. Отметь впечатления от заданий или пройди опрос.' : summary}</p>
        {readiness && <div className="career-quest-progress">
          <label><span>Задания</span><strong>{readiness.completed_quests} из {readiness.total_quests}</strong>
            <progress aria-label="Завершённые задания" max={Math.max(1, readiness.total_quests)} value={readiness.completed_quests} />
          </label>
          <small>{readiness.ready ? 'Карьерный профиль готов' : 'Первые впечатления'}</small>
        </div>}
      </section>
      {(profile.survey_available !== undefined || survey !== undefined || openSurvey) &&
        <SurveyPanel profile={profile} state={survey} error={surveyError} retry={retrySurvey} open={openSurvey} />}
      <section className="career-panel">
        <div className="career-card-top"><h3>Интересы на практике</h3>{readiness?.ready === false && <span className="career-badge">Предварительно</span>}</div>
        <ul className="career-bars">{profile.directions.map(direction => <li key={direction.code} data-direction={directionTones[direction.code]}>
          <div><strong>{direction.title}</strong><span>{direction.score === null ? 'Нет оценок' : `${fmtScore(direction.score)} / 5`}</span></div>
          {direction.score === null ? <span className="career-no-score" aria-hidden="true" /> : <progress max={5} value={direction.score} aria-label={`Практика: ${direction.title}`} />}
        </li>)}</ul>
        {divergent && <p className="career-note">На практике тебе понравилось другое, чем в опросе.</p>}
        {mixed && !divergent && <p className="career-note">В ответах и заданиях есть разные впечатления.</p>}
        {uneven && <p className="career-note">Ты оценил похожие задания по-разному или не захотел их повторить.</p>}
      </section>
      <section className="career-panel">
        <h3>Твои интересы</h3>
        {highlighted.length ? <div className="career-actions">{highlighted.map(traitButton)}</div> : <p>Появятся после первых ответов или оценок.</p>}
        {!!traits.length && <button className="career-link" type="button" onClick={() => setScreen('interests')}>Все интересы →</button>}
      </section>
      <section className="career-panel">
        <h3>Профессии для знакомства</h3>
        {profile.careers.length ? <div className="career-professions">{profile.careers.map(item => {
          const status = item.preliminary ? 'Первые впечатления' : 'Стоит попробовать'
          const basis = basisLabels[item.basis ?? ''] ?? item.tasks
          return <button className="career-profession" type="button" key={item.code}
            aria-label={`${item.title} ${status}. ${basis}`} onClick={() => setSelected({ type: 'career', id: item.code })}>
            <strong>{item.title} <span aria-hidden="true">›</span></strong>
            <small>{status}</small><span>{basis}</span>
          </button>
        })}</div> : <p>Появятся по мере знакомства с заданиями и опросом.</p>}
      </section>
      {next && <section className="career-panel career-next">
        <h3>Что попробовать дальше</h3><strong>{next.title}</strong><p>{next.explanation}</p>
        {next.quest_id !== null && openQuest && <button type="button" onClick={() => openQuest(next.quest_id!)}>Открыть задание</button>}
      </section>}
      <div className="career-extra career-actions">
        {history && <button type="button" onClick={() => setScreen('history')}>История проб и статистика</button>}
        <button type="button" onClick={() => setScreen('details')}>Подробные результаты</button>
      </div>
    </>}
  </div>
}
