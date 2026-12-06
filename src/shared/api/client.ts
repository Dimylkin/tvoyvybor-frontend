export interface QuestionnaireAnswer { status: 'answered' | 'skipped' | 'unsure' | 'neither', value?: number | string[] | null }
export interface QuestionnaireQuestion { id: string, format: 'scale' | 'choice' | 'bipolar', context?: string, text: string, prompt?: string, max_choices?: number, options?: { id: string, label: string }[], alternatives?: { id: string, label: string }[] }
export interface QuestionnaireAttempt { id: number, number: number, catalog_version: number, interpretation_version: number, status: 'in_progress' | 'completed', current_question_id: string, revision: number, answers: Record<string, QuestionnaireAnswer>, started_at: string, completed_at: string | null }
export interface QuestionnaireHistoryEntry { id: number, number: number, catalog_version: number, completed_at: string | null }
export type QuestionnaireView = 'overview' | 'results' | 'retake' | 'continue'
export interface QuestionnaireState { status: 'not_started' | 'in_progress' | 'completed', current: QuestionnaireAttempt | null, last_completed: QuestionnaireAttempt | null, history?: QuestionnaireHistoryEntry[] }
export interface CareerQuestionEvidence {
  question_id: string
  title: string
  text: string
  format: QuestionnaireQuestion['format']
  response: string
}
export interface CareerContext {
  label: 'positive' | 'weak' | 'mixed' | 'relative' | 'insufficient'
  positive_questions?: string[]
  negative_questions?: string[]
  neither_questions?: string[]
  comparative_questions?: string[]
  choice_questions?: string[]
  high_questions?: string[]
  low_questions?: string[]
  evidence?: CareerQuestionEvidence[]
}
export type CareerComparison = 'aligned' | 'divergent' | 'mixed' | 'insufficient'
export interface CareerObservation {
  quest_id: number
  title: string
  activity: string
  rating: number
  reason: string | null
  questionnaire_order?: 'before' | 'after' | null
}
export interface CareerDirection {
  code: string
  title: string
  score: number | null
  traits: string[]
  coverage: number
  attempted?: number
  rated?: number
  action_count?: number
  sufficient?: boolean
  uneven?: boolean
  mixed_repeat?: boolean
  repeat_support?: boolean
  divergent?: boolean
  comparison?: Record<string, CareerComparison>
  questionnaire?: Record<string, CareerContext>
  quests?: { id: number, title: string, kind: string, completed: boolean, rated: boolean }[]
  trials?: { kind: string, score: number | null, observations: CareerObservation[], has_main_rating?: boolean, main_actions?: string[] }[]
}
export type QuestionnaireResult = QuestionnaireAttempt & { interests?: Record<string, number>, summary?: Record<string, CareerContext>, catalog: QuestionnaireQuestion[] }

export interface GameState {
  stage: 'intro' | 'interaction' | 'mini-game' | 'return' | 'result' | 'complete'
  assistant_questions?: string[]
  intro_deferred?: boolean
  code_answer?: string
  interview_history?: string[]
  proposal_draft?: Record<string, string>
  intro_line?: number
  debrief_line?: number
  repair_code?: string
  failed_checks?: number
  user_trace?: { step: string, passed: boolean, message: string }[]
  choices?: string[]
  seen: string[]
  attempts: number
  hints: number
  example_used: boolean
  example_shown?: boolean
  user_checks?: Record<string, boolean>
  extra_exploration: number
  extra_result?: string
  active_seconds: number
  voluntary: boolean
  success: boolean
  feedback: string
  reaction?: string
  code?: string
  properties?: Record<string, string>
  device_results?: Record<string, { overflow: boolean, cards: boolean, button: boolean, readability: boolean }>
  checked?: string[]
  tests?: { input: (number | null)[], passed: boolean, detail: string }[]
  user_step?: number
}
export interface GameActionResult { state: GameState, awards: Achievement[] }

export interface QuestObjective {
  id: number
  title: string
  description: string
  objective_type: string
  required_count: number
  current_count: number
  completed: boolean
  is_required: boolean
}

export interface Quest {
  id: number
  slug: string
  title: string
  description: string
  category: string
  location_slug: string
  giver_npc_id: string
  status: 'locked' | 'available' | 'active' | 'abandoned' | 'completed'
  accepted_at: string | null
  completed_at: string | null
  tracked: boolean
  objectives: QuestObjective[]
  gameplay?: { kind: string, state: GameState } | null
}

export async function acceptOfferedQuest(api: ApiClient, quest: Quest): Promise<Quest> {
  await api.offerQuest(quest.id, quest.giver_npc_id)
  return api.acceptQuest(quest.id)
}

export interface InteractionResult {
  accepted: boolean
  changes: { quest_id: number, objective_id: number, objective_completed: boolean, quest_completed: boolean }[]
}

export interface User {
  id: number
  email: string
  role: 'user' | 'admin'
  onboarding_completed: boolean
  intro_completed: boolean
  main_story_completed: boolean
}

export interface StoryState {
  intro_completed: boolean
  final_quest_unlocked: boolean
  final_quest_completed: boolean
  main_story_completed: boolean
}

export interface Direction {
  id: number
  slug: string
  title: string
  description: string
}

export type ScenarioState = 'locked' | 'available' | 'active' | 'completed' | 'skipped'

export interface Scenario {
  id: number
  direction_id: number
  slug: string
  title: string
  description: string
  state: ScenarioState
}

export interface InterestProfile {
  direction_scores: Record<string, number>
  event_count: number
}

export interface InterestEvent {
  task_id: number | null
  direction_id: number
  source: string
  weight: number
  explanation: string
}

export interface Recommendation {
  direction_id: number
  explanation: string
}

export interface Achievement {
  slug: string
  title: string
  description: string
}

export interface FinalReportDirection {
  direction_id: number
  title: string
  score: number
  reason: string
}

export interface FinalReport {
  career_profile?: CareerProfile
  event_count: number
  completed_task_count: number
  directions: FinalReportDirection[]
  observations: string[]
  next_steps: string[]
}

export interface ActivityInterest {
  code: string
  name: string
  description: string
  score: number
  evidence_count: number
  evidence: string[]
}

export interface ActivityRecommendation {
  name: string
  explanation: string
}

export interface LearningSuggestion {
  title: string
  action: string
  group: string
}

export interface ActivityReflection {
  response: 'repeat' | 'unsure' | 'not_mine'
  activity_code: string | null
  barrier: 'difficulty' | 'interface' | 'activity' | null
}
export interface ActivityHistory {
  quest_id: number
  title: string
  status: string
  published: boolean
  legacy_reaction: string | null
  activities: { code: string, label: string }[]
  reflection: ActivityReflection | null
}
export interface ReflectionV2 { quest_id: number, code: string, rating: number | 'unable' | null, reason: string | null, evidence_event_id: number }
export interface CareerProfile { highlighted_traits?: string[] }
export interface CareerProfile { version: number, status: 'empty' | 'preliminary' | 'established', conclusion?: string, orientation?: { kind: 'direction' | 'local' | 'survey' | 'none', codes: string[], title: string, explanation: string, preliminary: boolean, additional_directions: string[], close_directions: string[] }, survey_available?: boolean, survey_contexts?: Record<string, CareerContext>, practice_readiness?: { ready: boolean, total_quests: number, completed_quests: number, rated_quests: number }, rated_quests: number, directions: CareerDirection[], leaders: string[], careers: { code: string, title: string, score: number | null, traits: string[], tasks: string, skills: string[], exercises: string[], represented: boolean, basis?: string, priority?: 'primary' | 'additional' | 'other', rank_group?: number, preliminary?: boolean, question_evidence?: CareerQuestionEvidence[], question_contexts?: string[], evidence?: CareerObservation[] }[], survey_results?: { comparative: Record<string, { positive: number, negative: number, evidence: { question_id: string, value: number }[] }>, choices: Record<string, string[]>, absolute: Record<string, { value: number, signals: string[] }> } | null, traits: Record<string, { value: number, questionnaire: number | null, game: number | null, divergent: boolean, evidence: { quest_id: number, title: string, activity: string, rating: number, reason: string | null, recorded_at: string, questionnaire_order: 'before' | 'after' | null }[] }>, reflections: ReflectionV2[], repeat?: Record<string, boolean>, next_step: { quest_id: number | null, title: string, explanation: string } | null }
export interface ActivityProfile {
  career_profile?: CareerProfile
  event_count: number
  performance_score: number
  preliminary: boolean
  groups: ActivityInterest[]
  careers: ActivityRecommendation[]
  learning: LearningSuggestion[]
  additional: [string, string] | null
  observations: number
  history: ActivityHistory[]
  insights: { activity_code: string, label: string, status: 'hypothesis' | 'repeated' | 'mixed', evidence: { quest_id: number, title: string, description: string }[] }[]
  next_step: { quest_id: number | null, title: string, explanation: string } | null
  main_observation?: { activity_code: string, status: 'hypothesis' | 'repeated' | 'mixed', headline: string, interest: string, direction: string, example: string } | null
}

export interface AdminScenario {
  id: number
  direction_id: number
  slug: string
  title: string
  description: string
  is_published: boolean
}

export interface AdminTask {
  id: number
  scenario_id: number
  kind: string
  title: string
  content: Record<string, unknown>
  validation_config: Record<string, unknown>
  correct_explanation: string
  incorrect_explanation: string
  is_published: boolean
}

export interface AdminScenarioInput {
  direction_id: number
  slug: string
  title: string
  description: string
}

export interface AdminTaskInput {
  kind: 'choice'
  title: string
  content: Record<string, unknown>
  validation_config: Record<string, unknown>
  correct_explanation: string
  incorrect_explanation: string
}

interface TokenResponse {
  access_token: string
  token_type: string
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export class ApiClient {
  private readonly baseUrl: string
  private readonly getToken: () => string | null
  private readonly onUnauthorized: () => void
  private readonly fetchImpl: typeof fetch
  private profileRequest: Promise<ActivityProfile> | null = null
  private profileGeneration = 0
  private profileToken: string | null = null
  private invalidateProfile() { this.profileGeneration++; this.profileRequest = null }
  constructor(
    baseUrl: string,
    getToken: () => string | null,
    onUnauthorized: () => void,
    fetchImpl: typeof fetch = fetch.bind(globalThis),
  ) {
    this.baseUrl = baseUrl
    this.getToken = getToken
    this.onUnauthorized = onUnauthorized
    this.fetchImpl = fetchImpl
  }

  private async send(path: string, init: RequestInit, authenticated: boolean): Promise<Response> {
    const headers = new Headers(init.headers)
    if (init.body) headers.set('Content-Type', 'application/json')
    const token = authenticated ? this.getToken() : null
    if (token) headers.set('Authorization', `Bearer ${token}`)

    let response: Response
    try {
      response = await this.fetchImpl(`${this.baseUrl.replace(/\/$/, '')}${path}`, { ...init, headers })
    } catch {
      throw new Error('Не удалось связаться с сервером. Проверьте подключение и повторите попытку.')
    }

    if (!response.ok) {
      if (response.status === 401 && token && token === this.getToken()) this.onUnauthorized()
      const body: unknown = await response.json().catch(() => null)
      const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null
      throw new ApiError(response.status, typeof detail === 'string' ? detail : `Ошибка сервера (${response.status})`)
    }
    return response
  }

  private async request<T>(path: string, init: RequestInit = {}, authenticated = true): Promise<T> {
    const response = await this.send(path, init, authenticated)
    return response.json() as Promise<T>
  }

  private async requestVoid(path: string, init: RequestInit = {}): Promise<void> {
    await this.send(path, init, true)
  }

  register(email: string, password: string): Promise<User> {
    return this.request('/auth/register', { method: 'POST', body: JSON.stringify({ email, password }) }, false)
  }

  login(email: string, password: string): Promise<TokenResponse> {
    return this.request('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }, false)
  }

  async questAction(id: number, requestId: string, action: string, payload: Record<string, unknown> = {}): Promise<GameActionResult> { const result = await this.request<GameActionResult>(`/quests/${id}/actions`, { method: 'POST', body: JSON.stringify({ request_id: requestId, action, payload }) }); if (action !== 'engage') this.invalidateProfile(); return result }
  quests(): Promise<Quest[]> { return this.request('/quests') }
  offerQuest(id: number, npcId: string): Promise<Quest> { return this.request(`/quests/${id}/offer`, { method: 'POST', body: JSON.stringify({ npc_id: npcId }) }) }
  async acceptQuest(id: number): Promise<Quest> {
    const quest = await this.request<Quest>(`/quests/${id}/accept`, { method: 'POST' })
    this.invalidateProfile()
    return quest
  }
  async abandonQuest(id: number): Promise<Quest> {
    const quest = await this.request<Quest>(`/quests/${id}/abandon`, { method: 'POST' })
    this.invalidateProfile()
    return quest
  }
  trackQuest(id: number | null): Promise<{ quest_id: number | null }> { return this.request('/quests/tracked', { method: 'PUT', body: JSON.stringify({ quest_id: id }) }) }
  terminal(requestId: string): Promise<{ log: string, port: number }> { return this.request('/game/backend-terminal', { method: 'POST', body: JSON.stringify({ request_id: requestId }) }) }
  interact(requestId: string, eventType: string, targetKey: string, payload: Record<string, unknown> = {}): Promise<InteractionResult> { return this.request('/game/interactions', { method: 'POST', body: JSON.stringify({ request_id: requestId, event_type: eventType, target_key: targetKey, payload }) }) }

  questionnaireCatalog(version: number): Promise<{ version: number, questions: QuestionnaireQuestion[] }> { return this.request(`/questionnaire/catalog?version=${version}`) }
  questionnaireResults(id: number): Promise<QuestionnaireResult> { return this.request(`/questionnaire/attempts/${id}/results`) }
  questionnaireCapabilities(): Promise<{ latest_catalog_version: number }> { return this.request('/questionnaire/capabilities') }
  questionnaireState(version: number): Promise<QuestionnaireState> { return this.request(`/questionnaire/state?version=${version}&history=true`) }
  startQuestionnaire(requestId: string, retake: boolean, version: number): Promise<QuestionnaireAttempt> { return this.request('/questionnaire/attempts', { method: 'POST', body: JSON.stringify({ request_id: requestId, retake, catalog_version: version }) }) }
  saveQuestionnaire(id: number, requestId: string, revision: number, currentQuestionId: string, answer?: { question_id: string, answer: QuestionnaireAnswer }): Promise<QuestionnaireAttempt> { return this.request(`/questionnaire/attempts/${id}/progress`, { method: 'PUT', body: JSON.stringify({ request_id: requestId, expected_revision: revision, current_question_id: currentQuestionId, answer }) }) }
  async completeQuestionnaire(id: number, requestId: string, revision: number): Promise<QuestionnaireAttempt> { const result = await this.request<QuestionnaireAttempt>(`/questionnaire/attempts/${id}/complete`, { method: 'POST', body: JSON.stringify({ request_id: requestId, expected_revision: revision }) }); this.invalidateProfile(); return result }
  me(): Promise<User> { return this.request('/auth/me') }
  gameState(): Promise<StoryState> { return this.request('/game/state') }
  completeGameIntro(): Promise<StoryState> { return this.request('/game/intro-complete', { method: 'PUT' }) }
  completeFinalQuest(): Promise<StoryState> { return this.request('/game/final-quest/complete', { method: 'PUT' }) }
  completeOnboarding(): Promise<User> { return this.request('/auth/me/onboarding-complete', { method: 'PUT' }) }
  directions(): Promise<Direction[]> { return this.request('/directions') }
  scenarios(): Promise<Scenario[]> { return this.request('/scenarios') }
  interestProfile(): Promise<InterestProfile> { return this.request('/interest-profile') }
  interestEvents(): Promise<InterestEvent[]> { return this.request('/interest-events') }
  recommendation(): Promise<Recommendation | null> { return this.request('/recommendation') }
  achievements(): Promise<Achievement[]> { return this.request('/achievements') }
  finalReport(): Promise<FinalReport> { return this.request('/final-report') }
  activityProfile(): Promise<ActivityProfile> {
    const token = this.getToken()
    if (token !== this.profileToken) { this.profileToken = token; this.invalidateProfile() }
    if (this.profileRequest) return this.profileRequest

    const generation = this.profileGeneration
    const isCurrent = () => generation === this.profileGeneration && token === this.getToken()
    const request = this.request<ActivityProfile>('/activity-profile')
      .then(
        value => isCurrent() ? value : this.activityProfile(),
        error => {
          if (!isCurrent()) return this.activityProfile()
          throw error
        },
      )
      .finally(() => {
        if (this.profileRequest === request) this.profileRequest = null
      })
    this.profileRequest = request
    return request
  }
  async reflectQuestV2(id: number, requestId: string, changes: { code: string, rating: number | 'unable' | null, reason: string | null }[], repeat: boolean | null, clearRepeat = false): Promise<unknown> { const result = await this.request(`/quests/${id}/reflection-v2`, { method: 'PUT', body: JSON.stringify({ request_id: requestId, changes, repeat, ...(clearRepeat ? { clear_repeat: true } : {}) }) }); this.invalidateProfile(); return result }
  async reflectQuest(id: number, requestId: string, reflection: ActivityReflection): Promise<ActivityReflection> { const result = await this.request<ActivityReflection>(`/quests/${id}/reflection`, { method: 'POST', body: JSON.stringify({ request_id: requestId, ...reflection }) }); this.invalidateProfile(); return result }
  adminDirections(): Promise<Direction[]> { return this.directions() }
  adminScenarios(): Promise<AdminScenario[]> { return this.request('/admin/scenarios') }
  adminTasks(scenarioId: number): Promise<AdminTask[]> { return this.request(`/admin/scenarios/${scenarioId}/tasks`) }
  createAdminScenario(input: AdminScenarioInput): Promise<AdminScenario> { return this.request('/admin/scenarios', { method: 'POST', body: JSON.stringify(input) }) }
  updateAdminScenario(id: number, input: AdminScenarioInput): Promise<AdminScenario> { return this.request(`/admin/scenarios/${id}`, { method: 'PUT', body: JSON.stringify(input) }) }
  deleteAdminScenario(id: number): Promise<void> { return this.requestVoid(`/admin/scenarios/${id}`, { method: 'DELETE' }) }
  setAdminScenarioPublication(id: number, isPublished: boolean): Promise<AdminScenario> {
    return this.request(`/admin/scenarios/${id}/${isPublished ? 'publish' : 'unpublish'}`, { method: 'PUT' })
  }
  createAdminTask(scenarioId: number, input: AdminTaskInput): Promise<AdminTask> { return this.request(`/admin/scenarios/${scenarioId}/tasks`, { method: 'POST', body: JSON.stringify(input) }) }
  updateAdminTask(id: number, input: AdminTaskInput): Promise<AdminTask> { return this.request(`/admin/tasks/${id}`, { method: 'PUT', body: JSON.stringify(input) }) }
  deleteAdminTask(id: number): Promise<void> { return this.requestVoid(`/admin/tasks/${id}`, { method: 'DELETE' }) }
  setAdminTaskPublication(id: number, isPublished: boolean): Promise<AdminTask> {
    return this.request(`/admin/tasks/${id}/${isPublished ? 'publish' : 'unpublish'}`, { method: 'PUT' })
  }
}
