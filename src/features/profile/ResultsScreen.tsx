import { useEffect, useState } from 'react'
import type { Achievement, ActivityProfile, ApiClient, Scenario } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'
import { openQuestFromProfile } from '../../shared/navigation/hashRoutes'
import { LoadState } from '../../shared/ui/LoadState'
import { ActivitySummary } from './ActivitySummary'
import { CareerProfile } from './CareerProfile'
import { questStatus } from './activityLabels'

export function ResultsScreen({ api, compact = false }: { api: ApiClient, compact?: boolean }) {
  const [data, setData] = useState<{ profile: ActivityProfile, achievements: Achievement[], scenarios: Scenario[] } | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => { let live = true; Promise.all([api.activityProfile(), api.achievements(), api.scenarios()]).then(([profile, achievements, scenarios]) => { if (live) setData({ profile, achievements, scenarios }) }).catch(e => { if (live) setError(errorMessage(e)) }); return () => { live = false } }, [api, revision])
  return <main className="content"><div className="page-heading"><h1>{compact ? 'Отчёт' : 'Результаты'}</h1><p>Твои пробы и достижения.</p></div>
    {error ? <LoadState error={error} retry={() => { setError(''); setRevision(v => v + 1) }} /> : !data ? <p>Загружаем результаты…</p> : <>{data.profile.career_profile ? <CareerProfile profile={data.profile.career_profile} openQuest={openQuestFromProfile} /> : <ActivitySummary profile={data.profile} openQuest={openQuestFromProfile} />}<section className="panel"><h2>История прохождений</h2><p>Старые сценарии: {data.scenarios.filter(item => item.state === 'completed').length} из {data.scenarios.length}</p>{(data.profile.history ?? []).map(item => <p key={item.quest_id}>{item.title}: {questStatus(item.status)}</p>)}</section><section className="panel"><h2>Достижения</h2>{data.achievements.length ? data.achievements.map(item => <p key={item.slug}><strong>{item.title}</strong> — {item.description}</p>) : <p>Пока нет достижений.</p>}</section></>}
  </main>
}
