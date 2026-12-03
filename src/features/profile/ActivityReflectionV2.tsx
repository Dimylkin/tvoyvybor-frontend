import { useRef, useState } from 'react'
import type { ActivityHistory, ApiClient, ReflectionV2 } from '../../shared/api/client'
import './reflection.css'

type Rating = ReflectionV2['rating']
type ReflectionValue = Pick<ReflectionV2, 'rating' | 'reason'>
const ratings = [1, 2, 3, 4, 5]
const reasons = [
  ['difficulty', 'Было сложно'],
  ['knowledge', 'Не хватило знаний'],
  ['interface', 'Было неудобно'],
  ['activity', 'Не понравилось само действие'],
  ['other', 'Другое'],
]

export function ActivityReflectionV2({ api, item, existing = [], existingRepeat = null, onSaved, onClose, station = false }: {
  api: ApiClient, item: ActivityHistory, existing?: ReflectionV2[], existingRepeat?: boolean | null,
  onSaved: () => Promise<void>, onClose: () => void, station?: boolean,
}) {
  const [initial] = useState<Record<string, ReflectionValue>>(() => Object.fromEntries(
    existing.filter(value => value.quest_id === item.quest_id && item.activities.some(activity => activity.code === value.code))
      .map(({ code, rating, reason }) => [code, { rating, reason }]),
  ))
  const [values, setValues] = useState(initial)
  const [initialRepeat] = useState(existingRepeat)
  const [repeat, setRepeat] = useState(initialRepeat)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ key: string, id: string } | null>(null)

  function chooseRating(code: string, rating: Rating) {
    setValues(current => ({
      ...current,
      [code]: {
        rating: current[code]?.rating === rating ? null : rating,
        reason: typeof rating === 'number' && rating <= 2 && current[code]?.rating !== rating ? current[code]?.reason ?? null : null,
      },
    }))
  }

  async function save() {
    const changes = Object.entries(values)
      .filter(([code, value]) => initial[code] ? initial[code].rating !== value.rating || initial[code].reason !== value.reason : value.rating !== null)
      .map(([code, value]) => ({ code, ...value }))
    if (!changes.length && repeat === initialRepeat) { onClose(); return }
    const repeatValue = repeat === initialRepeat ? null : repeat
    const clearRepeat = repeat === null && initialRepeat !== null
    const key = JSON.stringify([changes, repeatValue, clearRepeat])
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }

    setBusy(true)
    setError('')
    try {
      await api.reflectQuestV2(item.quest_id, request.current.id, changes, repeatValue, clearRepeat)
      await onSaved()
      onClose()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Не удалось сохранить впечатления.')
    } finally {
      setBusy(false)
    }
  }

  const tabs = station ? 'task-tabs' : 'phone-tabs'
  return <section className={station ? 'impression impression-station' : 'phone-card impression'}>
    <div className={station ? 'task-header impression-heading' : 'impression-heading'}>
      <div>
        <span className={station ? 'eyebrow' : 'phone-kicker'}>{item.title}</span>
        <h2>Впечатление от задания</h2>
      </div>
    </div>
    <div className={station ? 'task-body impression-body' : 'impression-body'}>
      <p className="impression-hint">Оцени действия, о которых есть что сказать.</p>
      {item.activities.map(activity => {
        const value = values[activity.code]
        const low = typeof value?.rating === 'number' && value.rating <= 2
        return <fieldset className="impression-action" key={activity.code}>
          <legend>{activity.label}</legend>
          <div className={`${tabs} impression-scale`}>
            {ratings.map(rating => <button type="button" key={rating} disabled={busy} aria-pressed={value?.rating === rating}
              onClick={() => chooseRating(activity.code, rating)}>{rating}</button>)}
          </div>
          <div className="impression-scale-labels"><span>Совсем не понравилось</span><span>Очень понравилось</span></div>
          {value?.rating === 'unable' && <small>Ранее: затруднился с оценкой</small>}
          {low && <label className="impression-reason">Что повлияло?
            <select value={value.reason ?? ''} disabled={busy} onChange={event => {
              const reason = event.target.value || null
              setValues(current => ({ ...current, [activity.code]: { ...current[activity.code], reason } }))
            }}>
              <option value="">Необязательно</option>
              {reasons.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>}
        </fieldset>
      })}
      <fieldset className="impression-repeat">
        <legend>Хотелось бы тебе попробовать похожее задание?</legend>
        <div className={`${tabs} impression-scale impression-choices`}>
          {[true, false].map(value => <button key={String(value)} type="button" disabled={busy} aria-pressed={repeat === value}
            onClick={() => setRepeat(current => current === value ? null : value)}>{value ? 'Да' : 'Нет'}</button>)}
        </div>
      </fieldset>
      {error && <p className="impression-error" role="alert">{error}</p>}
    </div>
    <div className={station ? 'questionnaire-footer impression-footer' : 'phone-actions impression-footer'}>
      <button className={station ? undefined : 'phone-back'} type="button" disabled={busy} onClick={onClose}>Позже</button>
      <button className={station ? 'primary' : undefined} type="button" disabled={busy} onClick={() => void save()}>{busy ? 'Сохраняем…' : 'Сохранить'}</button>
    </div>
  </section>
}
