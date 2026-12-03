type Route = 'login' | 'register' | 'hub' | 'building' | 'profile' | 'results' | 'admin' | 'help'

export function currentRoute(): Route {
  const path = window.location.hash.slice(2).split('?')[0]
  if (path.startsWith('game/')) return 'hub'
  if (path.startsWith('building/')) return 'building'
  return path === 'register' || path === 'hub' || path === 'profile' || path === 'results' || path === 'admin' || path === 'help' ? path : 'login'
}
export function navigate(route: Route) { window.location.hash = `/${route}` }
export function openQuestFromProfile(id: number) { window.location.hash = `/hub?questId=${id}` }
export function buildingId() { const id = window.location.hash.slice(11); if (id === 'main') return 'main' as const; const value = Number(id); return Number.isInteger(value) && value > 0 ? value : null }
