import assert from 'node:assert/strict'
import { after, afterEach, test } from 'node:test'
import { JSDOM } from 'jsdom'
import React from 'react'
import { createServer } from 'vite'

const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost/' })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator })
globalThis.localStorage = dom.window.localStorage
globalThis.sessionStorage = dom.window.sessionStorage
globalThis.HTMLElement = dom.window.HTMLElement
globalThis.MutationObserver = dom.window.MutationObserver
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const { render, screen, cleanup, fireEvent, waitFor } = await import('@testing-library/react')
// Expose existing screens to test the same components used by the application routes.
const vite = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
const { MentorConversation } = await vite.ssrLoadModule('/src/features/campus/MentorDialogue.tsx')
const { ProfileScreen } = await vite.ssrLoadModule('/src/features/profile/ProfileScreen.tsx')
const { ResultsScreen } = await vite.ssrLoadModule('/src/features/profile/ResultsScreen.tsx')
const { QuestProfile } = await vite.ssrLoadModule('/src/features/profile/QuestProfile.tsx')
const { CareerProfile } = await vite.ssrLoadModule('/src/features/profile/CareerProfile.tsx')
const { QuestInteraction } = await vite.ssrLoadModule('/src/features/quests/QuestInteraction.tsx')
const { Questionnaire } = await vite.ssrLoadModule('/src/features/questionnaire/Questionnaire.tsx')
const { ActivityReflectionV2 } = await vite.ssrLoadModule('/src/features/profile/ActivityReflectionV2.tsx')
const { locationFor } = await vite.ssrLoadModule('/src/features/campus/world/world.ts')
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })
after(async () => { await vite.close(); dom.window.close() })

function makeProfile(status = 'hypothesis') {
  return {
    event_count: 1, performance_score: 0, preliminary: true, observations: 1,
    main_observation: { activity_code: 'investigation', status, headline: labels[status], interest: 'Тебе интересно искать причины.', direction: 'QA', example: 'Проверь две гипотезы.' },
    groups: [], learning: [], additional: null,
    insights: [{ activity_code: 'investigation', label: 'Искать причины', status, evidence: [{ quest_id: 1, title: 'Пятничный релиз', description: 'В «Пятничном релизе» ты искал причину сбоя.' }] }],
    careers: status === 'repeated' ? [{ name: 'QA', explanation: 'В QA ищут причины сбоев.' }] : [],
    next_step: { quest_id: 2, title: 'Почему всё стало лучше?', explanation: 'Объясни аномалию в данных.' }, history: [],
  }
}
const noop = () => {}
const labels = { hypothesis: 'Возможно, тебе интересно попробовать это снова.', repeated: 'Этот интерес повторился в разных ситуациях.', mixed: 'В разных ситуациях впечатления различались.' }

test('low ratings stay in details and insufficient practice is not shown as a full score', () => {
  const profile = {
    conclusion: 'local', leaders: [], careers: [],
    traits: { code: { value: 2, game: 2, questionnaire: null, divergent: false, evidence: [] } },
    directions: [{ code: 'backend', title: 'Backend', score: 5, sufficient: false, coverage: 0.5 }],
  }
  render(React.createElement(CareerProfile, { profile }))
  assert.ok(screen.getByText('Пока не выделились занятия, которые особенно тебе понравились.'))
  assert.ok(screen.getByText('Недостаточно оценок'))
  assert.equal(screen.queryByRole('progressbar', { name: 'Практика: Backend' }), null)
  fireEvent.click(screen.getByRole('button', { name: 'Подробные результаты' }))
  assert.ok(screen.getByText('Недостаточно оценок'))
  assert.equal(screen.queryByRole('progressbar', { name: 'Практика: Backend' }), null)
  fireEvent.click(screen.getByRole('button', { name: /К профилю/ }))
  fireEvent.click(screen.getByRole('button', { name: /Все интересы/ }))
  assert.ok(screen.getByRole('button', { name: 'Код' }))
})

test('completed route without ratings offers retake and shows all equally ranked careers', () => {
  let surveyView = null
  const card = code => ({ code, title: code, score: null, skills: [], exercises: [],
    represented: false, preliminary: true, priority: 'primary', rank_group: 1, evidence: [] })
  const profile = {
    conclusion: 'empty', leaders: [], traits: {}, directions: [],
    survey_available: true,
    practice_readiness: { ready: false, total_quests: 6, completed_quests: 6, rated_quests: 0 },
    orientation: { kind: 'none', title: 'Знакомство с IT завершено!', explanation: 'Оцени впечатления.',
      additional_directions: [] },
    careers: ['a', 'b', 'c', 'd'].map(card),
  }
  render(React.createElement(CareerProfile, { profile, history: React.createElement('p', null, 'История'),
    openSurvey: view => { surveyView = view } }))
  fireEvent.click(screen.getByRole('button', { name: 'Пройти опрос заново' }))
  assert.equal(surveyView, 'retake')
  assert.ok(screen.getByText('Среди остальных вариантов есть равнозначные.'))
  assert.equal(screen.getAllByText('Основная рекомендация').length, 3)
  assert.equal(screen.queryByRole('button', { name: /^d Первые впечатления/ }), null)
  fireEvent.click(screen.getByRole('button', { name: 'Все профессии →' }))
  assert.ok(screen.getByRole('button', { name: /^d Первые впечатления/ }))
})

test('additional priorities do not imply equal ranking without the same group', () => {
  const card = (code, group) => ({ code, title: code, score: null, skills: [], exercises: [],
    represented: false, preliminary: true, priority: 'additional', rank_group: group, evidence: [] })
  const profile = { conclusion: 'local', leaders: [], traits: {}, directions: [],
    careers: [card('a', 1), card('b', 2), card('c', 3), card('d', 4)] }
  render(React.createElement(CareerProfile, { profile }))
  assert.equal(screen.queryByText('Среди остальных вариантов есть равнозначные.'), null)
  assert.equal(screen.getAllByText('Дополнительный вариант').length, 3)
  const professions = screen.getByRole('heading', { name: 'Профессии для знакомства' }).closest('section')
  assert.equal(professions.querySelectorAll('small').length, 6)
  cleanup()
  delete profile.careers[2].rank_group
  delete profile.careers[3].rank_group
  render(React.createElement(CareerProfile, { profile }))
  assert.equal(screen.queryByText('Среди остальных вариантов есть равнозначные.'), null)
})

test('the home screen uses server-selected interests and keeps conflicts in details', () => {
  const profile = { conclusion: 'local', leaders: [], careers: [], directions: [],
    highlighted_traits: ['testing'],
    traits: { code: { value: 1, game: 1, questionnaire: 5, divergent: true, evidence: [] },
      testing: { value: 5, game: 5, questionnaire: null, divergent: false, evidence: [] } },
    survey_results: { comparative: { code: { evidence: [{ question_id: 'q1', value: 1 }] } }, choices: {}, absolute: {} } }
  render(React.createElement(CareerProfile, { profile }))
  assert.ok(screen.getByRole('button', { name: 'Проверка' }))
  assert.equal(screen.queryByRole('button', { name: 'Код' }), null)
  fireEvent.click(screen.getByRole('button', { name: /Все интересы/ }))
  assert.ok(screen.getByRole('button', { name: 'Код' }))
})

test('questionnaire saves an edited answer when moving back', async () => {
  const attempt = { id: 1, revision: 1, current_question_id: 'Q02', answers: { Q02: { status: 'answered', value: 2 } } }
  const calls = []
  const api = {
    questionnaireCapabilities: async () => ({ latest_catalog_version: 4 }),
    questionnaireCatalog: async () => ({ questions: [{ id: 'Q01', format: 'scale', text: 'Первый вопрос' }, { id: 'Q02', format: 'scale', text: 'Второй вопрос' }] }),
    questionnaireState: async () => ({ status: 'in_progress', current: attempt, last_completed: null }),
    saveQuestionnaire: async (...args) => { calls.push(args); return { ...attempt, revision: 2, current_question_id: 'Q01' } },
  }
  render(React.createElement(Questionnaire, { api, onClose: noop }))
  await screen.findByText('Второй вопрос')
  fireEvent.click(screen.getByRole('radio', { name: /Очень интересно/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Назад' }))
  await screen.findByText('Первый вопрос')
  assert.deepEqual(calls[0].slice(2), [1, 'Q01', { question_id: 'Q02', answer: { status: 'answered', value: 5 } }])
})

test('questionnaire keeps a neutral bipolar answer distinct from neither', async () => {
  const attempt = { id: 1, revision: 0, catalog_version: 2, current_question_id: 'V2Q01', answers: {} }
  const calls = []
  const api = {
    questionnaireCapabilities: async () => ({ latest_catalog_version: 4 }),
    questionnaireCatalog: async () => ({ questions: [{ id: 'V2Q01', format: 'bipolar', context: 'Ситуация', text: 'Что ближе?', alternatives: [{ label: 'Первое' }, { label: 'Второе' }] }, { id: 'V2Q02', format: 'scale', text: 'Другой вопрос' }] }),
    questionnaireState: async () => ({ status: 'in_progress', current: attempt, last_completed: null }),
    saveQuestionnaire: async (...args) => { calls.push(args); return { ...attempt, revision: 1, current_question_id: 'V2Q02' } },
  }
  render(React.createElement(Questionnaire, { api, onClose: noop }))
  await screen.findByText('Что ближе?')
  assert.equal(screen.queryByRole('button', { name: /Ни один вариант/ }), null)
  assert.equal(screen.queryByRole('button', { name: /Пока не могу определиться/ }), null)
  fireEvent.click(screen.getByRole('radio', { name: 'Одинаково' }))
  fireEvent.click(screen.getByRole('button', { name: 'Дальше' }))
  await screen.findByText('Другой вопрос')
  assert.deepEqual(calls[0][4].answer, { status: 'answered', value: 0 })
})

test('a new questionnaire uses the catalogue version advertised by the server', async () => {
  const requested = []
  const questions = [{ id: 'V4Q01', format: 'bipolar', text: 'Новая ситуация?', alternatives: [{ id: 'left', label: 'Первый вариант' }, { id: 'right', label: 'Второй вариант' }] }]
  const api = {
    questionnaireCapabilities: async () => ({ latest_catalog_version: 4 }),
    questionnaireState: async version => { requested.push(['state', version]); return { status: 'not_started', current: null, last_completed: null } },
    questionnaireCatalog: async version => { requested.push(['catalog', version]); return { version, questions } },
    startQuestionnaire: async (_id, retake, version) => { requested.push(['start', version]); return { id: 2, catalog_version: version, revision: 0, current_question_id: 'V4Q01', answers: {}, retake } },
  }
  render(React.createElement(Questionnaire, { api, onClose: noop }))
  fireEvent.click(await screen.findByRole('button', { name: 'Начать' }))
  await screen.findByRole('heading', { name: 'Новая ситуация?' })
  assert.ok(requested.some(([action, version]) => action === 'state' && version === 4))
  assert.ok(requested.some(([action, version]) => action === 'start' && version === 4))
})

test('editing a rating preserves repeat unless explicitly cleared', async () => {
  const calls = []
  const api = { reflectQuestV2: async (...args) => calls.push(args) }
  const item = { quest_id: 7, activities: [{ code: 'coding', label: 'Код' }] }
  const existing = [{ quest_id: 7, code: 'coding', rating: 4, reason: null }]
  render(React.createElement(ActivityReflectionV2, { api, item, existing, existingRepeat: true, onSaved: async () => {}, onClose: noop }))
  assert.equal(screen.getByRole('button', { name: 'Да' }).getAttribute('aria-pressed'), 'true')
  fireEvent.click(screen.getByRole('button', { name: '5' }))
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => assert.equal(calls.length, 1))
  assert.deepEqual(calls[0].slice(2), [[{ code: 'coding', rating: 5, reason: null }], null, false])
  cleanup()
  render(React.createElement(ActivityReflectionV2, { api, item, existing, existingRepeat: true, onSaved: async () => {}, onClose: noop }))
  fireEvent.click(screen.getByRole('button', { name: 'Да' }))
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => assert.equal(calls.length, 2))
  assert.deepEqual(calls[1].slice(2), [[], null, true])
})

test('optional impressions save only selected answers and preserve historical ratings', async () => {
  const calls = []
  let closed = false
  const api = { reflectQuestV2: async (...args) => calls.push(args) }
  const item = { quest_id: 7, title: 'Пятничный релиз', activities: [
    { code: 'coding', label: 'Код' }, { code: 'testing', label: 'Проверка' },
  ] }
  const existing = [{ quest_id: 7, code: 'testing', rating: 'unable', reason: null }]
  const props = { api, item, existing, onSaved: async () => {}, onClose: () => { closed = true } }
  render(React.createElement(ActivityReflectionV2, props))
  assert.ok(screen.getByRole('heading', { name: 'Впечатление от задания' }))
  assert.equal(screen.queryByRole('button', { name: 'Очистить' }), null)
  assert.equal(screen.queryByRole('button', { name: 'Не могу оценить' }), null)
  for (const name of ['Да', 'Нет']) assert.equal(screen.getByRole('button', { name }).getAttribute('aria-pressed'), 'false')
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  assert.equal(closed, true)
  assert.equal(calls.length, 0)

  cleanup()
  render(React.createElement(ActivityReflectionV2, props))
  fireEvent.click(screen.getByRole('group', { name: 'Код' }).querySelector('button'))
  fireEvent.change(screen.getByLabelText('Что повлияло?'), { target: { value: 'knowledge' } })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await waitFor(() => assert.equal(calls.length, 1))
  assert.deepEqual(calls[0].slice(2), [[{ code: 'coding', rating: 1, reason: 'knowledge' }], null, false])
})

for (const status of Object.keys(labels)) {
  test(`four profile surfaces preserve the ${status} conclusion`, async () => {
    const profile = makeProfile(status)
    const api = { activityProfile: async () => profile, achievements: async () => [], scenarios: async () => [] }
    const assertConclusion = () => {
      assert.match(document.body.textContent, new RegExp(labels[status].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      assert.match(document.body.textContent, /В «Пятничном релизе» ты искал причину сбоя/)
      assert.match(document.body.textContent, /Почему всё стало лучше/)
      if (status !== 'mixed') assert.match(document.body.textContent, /QA/)
    }
    render(React.createElement(QuestProfile, { quests: [], activityProfile: profile }))
    assertConclusion(); cleanup()
    render(React.createElement(ProfileScreen, { api }))
    await screen.findByText('Твои наблюдения'); assertConclusion(); cleanup()
    render(React.createElement(ResultsScreen, { api }))
    await screen.findByText('Твои наблюдения'); assertConclusion(); cleanup()
    render(React.createElement(MentorConversation, { api, location: locationFor('narrator'), quests: [], story: { final_quest_unlocked: true, final_quest_completed: false }, onStory: noop, onAwards: noop, close: noop }))
    fireEvent.click(screen.getByRole('button', { name: /Понемногу\. Что здесь можно попробовать/ }))
    fireEvent.keyDown(window, { code: 'Space', key: ' ' })
    fireEvent.click(screen.getByRole('button', { name: /Покажи темы/ }))
    fireEvent.click(screen.getByText('Подвести итоги'))
    fireEvent.click(screen.getByRole('button', { name: /Пока не знаю/ }))
    assert.match(document.body.textContent, /следующий шаг в разделе «Что попробовать дальше»/)
    assert.doesNotMatch(document.body.textContent, new RegExp(labels[status].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
    assert.doesNotMatch(document.body.textContent, /В «Пятничном релизе» ты искал причину сбоя/)
  })
}

test('a completed historical quest can be clarified and reloaded from profile', async () => {
  let current = { ...makeProfile(), insights: [], history: [{ quest_id: 7, title: 'Старое дело', status: 'completed', published: true, legacy_reaction: 'interesting', activities: [{ code: 'coding', label: 'Работать над кодом' }], reflection: null }] }
  const calls = []
  const api = {
    activityProfile: async () => current,
    reflectQuest: async (id, requestId, reflection) => { calls.push({ id, requestId, reflection }); current = { ...current, history: [{ ...current.history[0], reflection }] } },
  }
  render(React.createElement(ProfileScreen, { api }))
  await screen.findByText('Старое дело')
  fireEvent.click(screen.getByText('История проб'))
  assert.ok(screen.getByText(/Ответ наставнику: Было интересно/))
  fireEvent.click(screen.getByRole('button', { name: 'Отметить впечатление' }))
  fireEvent.change(screen.getByLabelText('Действие'), { target: { value: 'coding' } })
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText(/Хочу повторить: Работать над кодом/)
  assert.equal(calls.length, 1); assert.equal(calls[0].id, 7); assert.equal(calls[0].reflection.activity_code, 'coding')
  cleanup(); render(React.createElement(ProfileScreen, { api }))
  assert.ok(await screen.findByText(/Хочу повторить: Работать над кодом/))
})

test('a failed test run keeps progress active without a station reflection', async () => {
  let attempted = false
  let saved = null
  const actions = []
  const code = 'def calculate_average(grades):\n    return 0'
  const initial = { id: 12, title: 'Очень маленькая фича', status: 'active', location_slug: 'backend', giver_npc_id: 'boris', accepted_at: '2026-01-01', gameplay: { kind: 'code', state: { stage: 'mini-game', seen: [], hints: 0, attempts: 0, active_seconds: 0, success: false, code, feedback: '' } } }
  const makeHistory = () => ({ quest_id: 12, title: initial.title, status: 'active', published: true, activities: attempted ? [{ code: 'coding', label: 'Работать над кодом' }] : [], reflection: saved })
  const api = {
    activityProfile: async () => ({ ...makeProfile(), history: [makeHistory()] }),
    questAction: async (_id, _requestId, action) => { actions.push(action); if (action === 'run') attempted = true; return { awards: [] } },
    reflectQuest: async (_id, _requestId, reflection) => { saved = reflection },
  }
  function Station() {
    const [quest, setQuest] = React.useState(initial)
    return React.createElement(QuestInteraction, { api, quest, userId: 1, target: 'terminal', close: noop, onAwards: noop, reload: async () => setQuest(q => ({ ...q, gameplay: { ...q.gameplay, state: { ...q.gameplay.state, attempts: 1, tests: [{ passed: false, input: [1], detail: 'не совпало' }] } } })) })
  }
  render(React.createElement(Station))
  assert.equal(screen.queryByRole('button', { name: 'Отметить впечатление' }), null)
  fireEvent.click(screen.getByRole('button', { name: 'Запустить тесты' }))
  assert.ok(await screen.findByText(/0 из 1 пройдены/))
  assert.equal(screen.queryByRole('button', { name: 'Отметить впечатление' }), null)
  assert.equal(saved, null)
  assert.ok(screen.getByText(/0 из 1 пройдены/))
  assert.ok(actions.includes('run'))
  assert.ok(!actions.includes('react'))
})

test('resuming after a saved report finishes the quest and retries V2 ratings safely', async () => {
  const { QuestConversation } = await vite.ssrLoadModule('/src/features/quests/QuestInteraction.tsx')
  const calls = []
  const actions = []
  const quest = { id: 51, title: 'Проба', status: 'active', location_slug: 'backend', giver_npc_id: 'boris', accepted_at: '2026-01-01', tracked: true, gameplay: { kind: 'code', state: { stage: 'result', hints: 0, attempts: 1 } } }
  const api = {
    questAction: async (_id, _uuid, action) => {
      actions.push(action)
      return { awards: [] }
    },
    activityProfile: async () => ({ history: [{ quest_id: 51, activities: [{ code: 'coding', label: 'Работать над кодом' }] }] }),
    reflectQuestV2: async (...args) => {
      calls.push(args)
      if (calls.length === 1) throw new Error('network')
    },
  }
  render(React.createElement(QuestConversation, { api, quests: [quest], location: locationFor('backend'), close: noop, reload: async () => {}, onAwards: noop, userId: 1 }))
  fireEvent.click(screen.getByText('Неплохо, было интересно.'))
  fireEvent.keyDown(window, { code: 'Space', key: ' ' })
  fireEvent.click(await screen.findByText('Поделиться впечатлениями'))
  assert.deepEqual(actions, ['finish'])
  fireEvent.click(screen.getByRole('button', { name: '5' }))
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }))
  await screen.findByText('До встречи!')
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], calls[1])
  assert.equal(calls[1][0], 51)
  assert.deepEqual(calls[1].slice(2), [[{ code: 'coding', rating: 5, reason: null }], null, false])
})

test('final dialogue survives profile failure and can open the report after saving', async () => {
  let saved = false
  let opened = false
  const api = { activityProfile: async () => { throw new Error('unavailable') }, completeFinalQuest: async () => { saved = true; return { final_quest_unlocked: true, final_quest_completed: true } } }
  render(React.createElement(MentorConversation, { api, location: locationFor('narrator'), quests: [], story: { final_quest_unlocked: true, final_quest_completed: false }, onStory: noop, onAwards: noop, onOpenProfile: () => { opened = true }, onQuestionnaire: noop, close: noop }))
  fireEvent.click(screen.getByRole('button', { name: /Понемногу\. Что здесь можно попробовать/ }))
  fireEvent.keyDown(window, { code: 'Space', key: ' ' })
  fireEvent.click(screen.getByRole('button', { name: /Покажи темы/ }))
  fireEvent.click(screen.getByText('Подвести итоги'))
  fireEvent.click(screen.getByRole('button', { name: /Пока не знаю/ }))
  fireEvent.click(screen.getByRole('button', { name: /Завершить разговор/ }))
  const open = await screen.findByRole('button', { name: /Открыть профиль/ })
  assert.equal(saved, true)
  fireEvent.click(open)
  assert.equal(opened, true)
})

test('multi-select disables only unselected options at the limit and saves on exit', async () => {
  const questions = [{
    id: 'V4Q16', format: 'choice', text: 'Выбор действия', max_choices: 2,
    options: ['Один', 'Два', 'Три'].map(label => ({ id: label, label })),
  }]
  let attempt = { id: 7, catalog_version: 5, revision: 0, current_question_id: 'V4Q16', answers: {} }
  let closed = false
  const api = {
    questionnaireCapabilities: async () => ({ latest_catalog_version: 5 }),
    questionnaireState: async () => ({ status: 'in_progress', current: attempt, last_completed: null }),
    questionnaireCatalog: async () => ({ questions }),
    saveQuestionnaire: async (_id, _requestId, revision, current_question_id, update) => {
      attempt = { ...attempt, revision: revision + 1, current_question_id, answers: { [update.question_id]: update.answer } }
      return attempt
    },
  }
  render(React.createElement(Questionnaire, { api, onClose: () => { closed = true } }))
  const one = await screen.findByRole('button', { name: 'Один' })
  const two = screen.getByRole('button', { name: 'Два' })
  const three = screen.getByRole('button', { name: 'Три' })
  fireEvent.click(one)
  fireEvent.click(two)
  assert.equal(three.disabled, true)
  assert.equal(one.disabled, false)
  fireEvent.click(three)
  assert.equal(one.getAttribute('aria-pressed'), 'true')
  assert.equal(two.getAttribute('aria-pressed'), 'true')
  fireEvent.click(one)
  assert.equal(three.disabled, false)
  fireEvent.click(three)
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить и выйти' }))
  await waitFor(() => assert.equal(closed, true))
  assert.deepEqual(attempt.answers.V4Q16, { status: 'answered', value: ['Два', 'Три'] })
  cleanup()
  render(React.createElement(Questionnaire, { api, onClose: noop }))
  assert.equal((await screen.findByRole('button', { name: 'Два' })).getAttribute('aria-pressed'), 'true')
  assert.equal(screen.getByRole('button', { name: 'Один' }).disabled, true)
})

test('questionnaire history renders its own catalogue and retake uses the latest version', async () => {
  const newest = { id: 2, number: 2, catalog_version: 5, answers: { V4Q01: { status: 'answered', value: 0 } } }
  const older = { id: 1, number: 1, catalog_version: 4, answers: { V4Q03: { status: 'skipped', value: null } } }
  const bipolar = { format: 'bipolar', alternatives: [{ label: 'Первая' }, { label: 'Вторая' }] }
  const questions = [{ ...bipolar, id: 'V4Q01', text: 'Первый вопрос V5' }]
  const api = {
    questionnaireCapabilities: async () => ({ latest_catalog_version: 5 }),
    questionnaireState: async () => ({ status: 'completed', current: null, last_completed: newest, history: [newest, older] }),
    questionnaireCatalog: async () => ({ questions }),
    questionnaireResults: async id => id === newest.id ? { ...newest, catalog: questions } : {
      ...older, catalog: [{ ...bipolar, id: 'V4Q03', text: 'Вопрос из V4' }],
    },
    startQuestionnaire: async (_requestId, retake, version) => {
      assert.equal(retake, true)
      assert.equal(version, 5)
      return { id: 3, catalog_version: version, revision: 0, current_question_id: 'V4Q01', answers: {} }
    },
  }
  render(React.createElement(Questionnaire, { api, onClose: noop }))
  await screen.findByText('Первый вопрос V5')
  assert.ok(screen.getByText(/Одинаково/))
  fireEvent.click(screen.getByText('История прохождений'))
  fireEvent.click(screen.getByRole('button', { name: 'Прохождение 1' }))
  await screen.findByText('Вопрос из V4')
  assert.ok(screen.getByText(/Пропущено/))
  fireEvent.click(screen.getByRole('button', { name: 'Пройти заново' }))
  fireEvent.click(screen.getByRole('button', { name: 'Начать повторное прохождение' }))
  await screen.findByRole('heading', { name: 'Первый вопрос V5' })
})

test('phone profile, web profile, and report share readiness, evidence and career card labels', async () => {
  const evidence = { question_id: 'V4Q21', title: 'Автоматизация', text: 'Автоматизация', format: 'scale', response: '5 / 5' }
  const observation = { quest_id: 3, title: 'Маленькая фича', activity: 'Работать над кодом', rating: 2, reason: 'difficulty', questionnaire_order: 'after' }
  const cards = ['questionnaire', 'practice', 'combined'].map(basis => ({
    code: basis, title: basis, basis, preliminary: true, score: null, skills: [], exercises: [],
    evidence: basis === 'questionnaire' ? [] : [observation],
    question_evidence: basis === 'practice' ? [] : [evidence],
  }))
  const traitGroups = {
    'Что тебе нравится делать': ['Визуализация', 'Исследование пользователей'],
    'Как тебе нравится работать': ['Организация', 'Планирование', 'Обратная связь'],
  }
  const profile = { ...makeProfile(), career_profile: {
    status: 'preliminary', conclusion: 'local', leaders: [], survey_available: true, reflections: [], traits: {},
    practice_readiness: { ready: false, total_quests: 6, completed_quests: 4, rated_quests: 5 },
    directions: [{ code: 'backend', title: 'Backend', score: 2, quests: [{ id: 3, title: 'Маленькая фича', completed: false, rated: true }], trials: [{ observations: [observation] }],
      comparison: { B: 'divergent' }, questionnaire: { B: { label: 'positive', high_questions: ['V4Q21'], positive_questions: [], evidence: [evidence] } } }],
    careers: cards,
    survey_results: { comparative: {}, absolute: {}, choices: Object.fromEntries(
      ['organization', 'planning', 'visualization', 'feedback', 'user_research', 'software'].map(name => [name, ['V4Q16']])
    ) },
  } }
  const api = { activityProfile: async () => profile, achievements: async () => [], scenarios: async () => [] }
  for (const element of [
    React.createElement(QuestProfile, { quests: [], activityProfile: profile }),
    React.createElement(ProfileScreen, { api }),
    React.createElement(ResultsScreen, { api }),
  ]) {
    render(element)
    await screen.findByText('Предварительно')
    assert.ok(screen.getByText('4 из 6'))
    const chart = screen.getByRole('heading', { name: 'Интересы на практике' }).closest('section')
    assert.doesNotMatch(chart.textContent, /понравилось другое|разные впечатления|не захотел/)
    assert.ok(screen.getByText('Серверная логика'))
    assert.equal(screen.queryByText(/Опрос был позже действия/), null)
    fireEvent.click(screen.getByRole('button', { name: 'Подробные результаты' }))
    assert.ok(screen.getByText('Завершено 4 из 6. С оценками 5 из 6.'))
    assert.ok(screen.getByText('На практике тебе понравилось другое.'))
    assert.ok(screen.getByText(/Опрос был позже действия/))
    fireEvent.click(screen.getByRole('button', { name: /К профилю/ }))
    fireEvent.click(screen.getByRole('button', { name: /Все интересы/ }))
    for (const [heading, names] of Object.entries(traitGroups)) {
      const section = screen.getByRole('heading', { name: heading }).closest('section')
      for (const name of names) assert.match(section.textContent, new RegExp(name))
    }
    fireEvent.click(screen.getByRole('button', { name: 'Планирование' }))
    assert.ok(screen.getByText('Первые впечатления по одному ответу.'))
    fireEvent.click(screen.getByRole('button', { name: /Все интересы/ }))
    assert.doesNotMatch(document.body.textContent, /software/)
    fireEvent.click(screen.getByRole('button', { name: /К профилю/ }))
    for (const [basis, explanation] of [
      ['questionnaire', 'По ответам опроса.'],
      ['practice', 'По впечатлениям от разных проб.'],
      ['combined', 'По ответам опроса и практическим впечатлениям.'],
    ]) {
      const button = screen.getByRole('button', { name: new RegExp(`^${basis} Первые впечатления`) })
      assert.doesNotMatch(button.textContent, /\/ 5/)
      fireEvent.click(button)
      assert.ok(screen.getByText(`Первые впечатления. ${explanation}`))
      if (basis !== 'practice') assert.ok(screen.getByText('Оценка занятия — 5 / 5.'))
      if (basis !== 'questionnaire') assert.ok(screen.getByText(/Работать над кодом — 2 \/ 5/))
      fireEvent.click(screen.getByRole('button', { name: /К профилю/ }))
    }
    cleanup()
  }
})
