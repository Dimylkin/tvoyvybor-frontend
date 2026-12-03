import { useEffect, useState } from 'react'
import type { ActivityProfile, ApiClient } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'
import { openQuestFromProfile } from '../../shared/navigation/hashRoutes'
import { LoadState } from '../../shared/ui/LoadState'
import { ActivityReflection } from './ActivityReflection'
import { ActivityReflectionV2 } from './ActivityReflectionV2'
import { ActivitySummary } from './ActivitySummary'
import { CareerProfile } from './CareerProfile'
import { activityLabel } from './activityLabels'

export function ProfileScreen({ api, compact = false }: { api: ApiClient, compact?: boolean }) {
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
