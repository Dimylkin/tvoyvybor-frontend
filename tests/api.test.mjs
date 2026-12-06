import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiClient, ApiError } from '../src/shared/api/client.ts'

test('protected requests use the saved token and return server progress', async () => {
  let requestedUrl = ''
  let authorization = ''
  const fetchMock = async (input, init) => {
    requestedUrl = String(input)
    authorization = new Headers(init?.headers).get('Authorization') ?? ''
    return Response.json([{ id: 7, status: 'active' }])
  }
  const client = new ApiClient('http://localhost:8000/', () => 'saved-token', () => {}, fetchMock)
  assert.deepEqual(await client.quests(), [{ id: 7, status: 'active' }])
  assert.equal(requestedUrl, 'http://localhost:8000/quests')
  assert.equal(authorization, 'Bearer saved-token')
})

test('401 on a protected request clears the session', async () => {
  let unauthorized = 0
  const fetchMock = async () => Response.json({ detail: 'Invalid authentication credentials' }, { status: 401 })
  const client = new ApiClient('', () => 'expired', () => { unauthorized += 1 }, fetchMock)
  await assert.rejects(client.me(), (error) => error instanceof ApiError && error.status === 401)
  assert.equal(unauthorized, 1)
})

test('delayed 401s from JSON and empty-response requests preserve the new session', async () => {
  let token = 'first-user'
  const pending = []
  const client = new ApiClient('/api', () => token, () => { token = null }, (_, init) => {
    const authorization = new Headers(init.headers).get('Authorization')
    if (authorization === 'Bearer first-user') return new Promise(resolve => pending.push(resolve))
    return Promise.resolve(Response.json({ id: 2 }))
  })

  const json = assert.rejects(client.me(), error => error instanceof ApiError && error.status === 401)
  const empty = assert.rejects(client.deleteAdminTask(7), error => error instanceof ApiError && error.status === 401)
  assert.equal(pending.length, 2)
  token = 'second-user'
  for (const respond of pending) respond(Response.json({ detail: 'Expired' }, { status: 401 }))
  await Promise.all([json, empty])
  assert.equal(token, 'second-user')
  assert.deepEqual(await client.me(), { id: 2 })
})

test('login does not send an old token or clear the session on invalid credentials', async () => {
  let authorization = ''
  let unauthorized = 0
  const fetchMock = async (_input, init) => {
    authorization = new Headers(init?.headers).get('Authorization') ?? ''
    return Response.json({ detail: 'Invalid credentials' }, { status: 401 })
  }
  const client = new ApiClient('', () => 'old-token', () => { unauthorized += 1 }, fetchMock)
  await assert.rejects(client.login('user@example.com', 'wrong'), (error) => error instanceof ApiError && error.message === 'Invalid credentials')
  assert.equal(authorization, '')
  assert.equal(unauthorized, 0)
})

test('network failure can be retried without invalidating the saved token', async () => {
  let unauthorized = 0
  const client = new ApiClient('', () => 'saved-token', () => { unauthorized += 1 }, async () => {
    throw new TypeError('offline')
  })

  await assert.rejects(client.me(), /Не удалось связаться с сервером/)
  assert.equal(unauthorized, 0)
})

test('quest interaction transmits the supplied request id and payload', async () => {
  const calls = []
  const client = new ApiClient('/api', () => 'saved-token', () => {}, async (input, init) => {
    calls.push({ url: String(input), method: init.method, body: JSON.parse(init.body) })
    return Response.json({ accepted: true, changes: [] })
  })
  await client.interact('3d1b3b10-9cae-4f10-a064-23fe0ef9a0b5', 'terminal_problem_fixed', 'backend_terminal', { port: 8080 })
  assert.deepEqual(calls, [{ url: '/api/game/interactions', method: 'POST', body: { request_id: '3d1b3b10-9cae-4f10-a064-23fe0ef9a0b5', event_type: 'terminal_problem_fixed', target_key: 'backend_terminal', payload: { port: 8080 } } }])
})

test('stage 7 report and publication requests match the server contract', async () => {
  const calls = []
  const client = new ApiClient('/api', () => 'saved-token', () => {}, async (input, init) => {
    calls.push({ url: String(input), method: init?.method, body: init?.body })
    return Response.json({})
  })

  await client.finalReport()
  await client.setAdminScenarioPublication(7, true)
  await client.setAdminScenarioPublication(7, false)
  await client.setAdminTaskPublication(9, true)
  await client.setAdminTaskPublication(9, false)

  assert.deepEqual(calls, [
    { url: '/api/final-report', method: undefined, body: undefined },
    { url: '/api/admin/scenarios/7/publish', method: 'PUT', body: undefined },
    { url: '/api/admin/scenarios/7/unpublish', method: 'PUT', body: undefined },
    { url: '/api/admin/tasks/9/publish', method: 'PUT', body: undefined },
    { url: '/api/admin/tasks/9/unpublish', method: 'PUT', body: undefined },
  ])
})

test('profile requests share a resource and late responses cannot restore stale data', async () => {
  let resolveOld
  let calls = 0
  const client = new ApiClient('/api', () => 'saved-token', () => {}, async input => {
    if (String(input).endsWith('/activity-profile')) {
      calls++
      if (calls === 1) return new Promise(resolve => { resolveOld = resolve })
      return Response.json({ version: 'new' })
    }
    return Response.json({ state: {}, awards: [] })
  })
  const old = client.activityProfile()
  const shared = client.activityProfile()
  assert.equal(old, shared)
  await client.questAction(1, 'request', 'finish')
  const current = await client.activityProfile()
  resolveOld(Response.json({ version: 'old' }))
  assert.deepEqual(current, { version: 'new' })
  assert.deepEqual(await old, current)
  assert.deepEqual(await shared, current)
  assert.equal(calls, 3)
})

test('a late failed profile request does not replace a newer profile', async () => {
  let rejectOld
  let calls = 0
  const client = new ApiClient('/api', () => 'saved-token', () => {}, async input => {
    if (String(input).endsWith('/activity-profile')) {
      calls++
      if (calls === 1) return new Promise((_resolve, reject) => { rejectOld = reject })
      return Response.json({ version: 'new' })
    }
    return Response.json({ state: {}, awards: [] })
  })
  const old = client.activityProfile()
  await client.questAction(1, 'request', 'finish')
  assert.deepEqual(await client.activityProfile(), { version: 'new' })
  rejectOld(new Error('old failure'))
  assert.deepEqual(await old, { version: 'new' })
})


test('profile reopens with a fresh recommendation after quest changes', async () => {
  let nextQuest = 1
  let reads = 0
  const client = new ApiClient('/api', () => 'saved-token', () => {}, async input => {
    const path = String(input)
    if (path.endsWith('/activity-profile')) {
      reads++
      return Response.json({ career_profile: { next_step: { quest_id: nextQuest } } })
    }
    if (path.endsWith('/accept')) nextQuest = 2
    if (path.endsWith('/abandon')) nextQuest = 1
    return Response.json({})
  })
  const next = async () => (await client.activityProfile()).career_profile.next_step.quest_id
  assert.equal(await next(), 1)
  await client.acceptQuest(2)
  assert.equal(await next(), 2)
  await client.abandonQuest(2)
  assert.equal(await next(), 1)

  nextQuest = 3 // An update made in another tab must also be visible.
  assert.equal(await next(), 3)
  assert.equal(reads, 4)
})
