import { useState } from 'react'
import type { CareerComparison, CareerContext, CareerDirection, CareerObservation, CareerProfile as Profile, CareerQuestionEvidence } from '../api'
import { activityLabel, careerTraitLabels as labels } from './activityLabels'

const contextLabels: Record<string, string> = { B: 'Серверная логика', F: 'Интерфейс', D: 'Данные', R: 'Требования' }
const signalLabels: Record<CareerContext['label'], string> = {
  positive: 'есть интерес',
  weak: 'слабый интерес',
  mixed: 'смешанные ответы',
  relative: 'в этих ситуациях ближе другая задача',
  insufficient: 'пока недостаточно ответов',
}
const comparisonLabels: Record<CareerComparison, string> = {
  aligned: 'Ответы и практические впечатления согласуются.',
  divergent: 'Ответы и практические впечатления расходятся.',
  mixed: 'Есть смешанные свидетельства.',
  insufficient: 'Для сравнения пока недостаточно данных.',
}
const evidenceLabels: Record<CareerQuestionEvidence['format'], string> = {
  bipolar: 'Сравнительный выбор',
  choice: 'Выбор действия',
  scale: 'Абсолютная оценка',
}
const basisLabels: Record<string, string> = {
  questionnaire: 'По ответам опроса.',
  first_impression: 'По первым впечатлениям от одной пробы.',
  practice: 'По впечатлениям от разных проб.',
  combined: 'По ответам опроса и практическим впечатлениям.',
}
const reasons: Record<string, string> = { difficulty: 'сложность', knowledge: 'не хватило знаний', interface: 'интерфейс', activity: 'само действие', other: 'другое' }
const groups: [string, string[]][] = [
  ['С чем интересно работать', ['code', 'systems', 'interfaces', 'data', 'people', 'requirements']],
  ['Что интересно делать', ['creation', 'analysis', 'investigation', 'fixing', 'testing', 'improvement', 'structuring', 'needs', 'visualization', 'user_research']],
  ['Рабочий подход', ['independent', 'collaboration', 'experiment', 'organization', 'planning', 'systemic', 'feedback', 'logical', 'creative', 'details', 'patterns']],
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
    <p>{card.preliminary ? 'Предварительная гипотеза.' : card.score !== null ? 'Поддержано независимыми практическими пробами.' : 'Профессия для знакомства.'} {basisLabels[card.basis ?? '']}</p>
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
      const scaleOnly = context.high_questions?.length && !context.positive_questions?.length && context.label === 'positive'
      return <div className="career-context" key={key}>
        <p>Опрос · {contextLabels[key] ?? key} — {scaleOnly ? 'предварительный интерес по абсолютной шкале' : signalLabels[context.label]}.</p>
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

export function CareerProfile({ profile, openQuest }: { profile: Profile, openQuest?: (id: number) => void }) {
  const [selected, setSelected] = useState<string | null>(null)
  const card = profile.careers.find(item => item.code === selected)
  if (card) return <CareerCard card={card} back={() => setSelected(null)} />

  const lead = profile.directions.filter(direction => profile.leaders.includes(direction.code)).map(direction => direction.title).join(', ')
  const headline = lead ? `Стоит присмотреться — ${lead}.` : {
    weak: 'Оценённые действия в целом вызвали мало интереса.',
    local: 'Это первые впечатления от отдельных проб.',
    survey: 'Это предварительный ориентир по ответам опроса.',
    empty: 'Пока недостаточно данных. Попробуй задание или ответь на вопросы об интересах.',
    no_clear_direction: 'Пока ни одно направление отчётливо не выделяется.',
  }[profile.conclusion ?? ''] ?? 'Попробуй разные действия, чтобы уточнить впечатления.'
  const readiness = profile.practice_readiness
  const nextStep = profile.next_step
  return <div className="career-profile">
    <section className="phone-card">
      <h3>Твой карьерный ориентир</h3><p>{headline}</p>
      {profile.survey_available !== undefined && <p>{profile.survey_available
        ? 'Опрос завершён.'
        : readiness?.rated_quests ? 'Опрос ещё не завершён. Профиль основан только на практических впечатлениях.' : 'Опрос ещё не завершён.'}</p>}
      {readiness ? <>
        <p>{readiness.ready ? 'Практическая оценка готова.' : 'Практическая оценка предварительная.'}</p>
        <p>Завершено {readiness.completed_quests} из {readiness.total_quests} проб. С оценками {readiness.rated_quests} из {readiness.total_quests}.</p>
      </> : <small>{profile.status === 'established' ? 'Вывод основан на оценённых пробах всех трёх направлений.' : 'Предварительный вывод. Данные ещё можно дополнить.'}</small>}
      {nextStep && <>
        <h4>Что попробовать дальше</h4><strong>{nextStep.title}</strong><p>{nextStep.explanation}</p>
        {nextStep.quest_id !== null && openQuest && <button type="button" onClick={() => openQuest(nextStep.quest_id!)}>Открыть задание</button>}
      </>}
    </section>
    <section className="phone-card"><h3>Опрос и практика</h3>
      {profile.directions.map(direction => <Direction key={direction.code} direction={direction} showSurvey={profile.survey_available !== false} />)}
    </section>
    {groups.map(([title, names]) => {
      const traits = names.flatMap(name => {
        const value = profile.traits[name]
        const support = new Set([
          ...(profile.survey_results?.comparative[name]?.evidence.filter(item => item.value > 0).map(item => item.question_id) ?? []),
          ...(profile.survey_results?.choices[name] ?? []),
        ]).size
        const absolute = Object.entries(profile.survey_results?.absolute ?? {}).filter(([, item]) => item.signals.includes(name))
        if (!value && !support && !absolute.length) return []
        return [<details key={name}><summary>{labels[name]}</summary>
          {support + absolute.length === 1 && <p>Предварительный сигнал по одному ответу.</p>}
          {support > 0 && <p>Предпочтение отмечено в ситуациях: {support}.</p>}
          {absolute.map(([id, item]) => <p key={id}>Абсолютная оценка интереса: {item.value} / 5.</p>)}
          {value?.questionnaire != null && <p>Опрос: {value.questionnaire.toFixed(1)} / 5 (предыдущая версия).</p>}
          {value?.game != null && <p>Практика: {value.game.toFixed(1)} / 5.</p>}
          {value?.divergent && <p>Ответ и игровой опыт различаются.</p>}
          {value?.evidence.map(item => <Observation key={`${item.quest_id}:${item.activity}`} item={item} />)}
        </details>]
      })
      return <section className="phone-card" key={title}><h3>{title}</h3>{traits.length ? traits : <p>Пока недостаточно наблюдений.</p>}</section>
    })}
    <section className="phone-card"><h3>Практические впечатления</h3>
      {profile.directions.some(direction => direction.score !== null) ? <p>Оценки действий доступны в разделе «Опрос и практика».</p> : <p>Пока нет оценённых действий.</p>}
      {Object.entries(profile.repeat ?? {}).map(([quest, repeat]) => <p key={quest}>
        {profile.directions.flatMap(direction => direction.quests ?? []).find(item => item.id === Number(quest))?.title ?? 'Проба'} · {repeat ? 'хочется повторить' : 'не хочется повторять'}.
      </p>)}
    </section>
    <section className="phone-card"><h3>Профессии для знакомства</h3>
      {profile.careers.length ? profile.careers.map(item => <button className="phone-card" type="button" key={item.code} onClick={() => setSelected(item.code)}>
        {item.title}{item.preliminary ? ' · предварительная гипотеза' : item.score !== null ? ` · ${item.score.toFixed(1)} / 5` : ''}
      </button>) : <p>Карточки появятся, когда будет достаточно данных.</p>}
    </section>
  </div>
}
