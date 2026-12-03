import { useEffect, useMemo, useState } from 'react'
import type { ApiClient, Direction, User } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'
import { LoadState } from '../../shared/ui/LoadState'
import { GameShell } from './GameShell'
import { locationFor } from './world/world'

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
