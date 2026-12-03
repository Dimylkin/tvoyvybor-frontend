import { useState } from 'react'
import type { Achievement, ApiClient, Quest } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'
import { Dialogue } from './Dialogue'
import type { locationFor } from './world/world'

const mentorIntro = [
  { text: 'Привет. Добро пожаловать. Здесь мы обычно не спрашиваем, кем ты видишь себя через пять лет. У нас даже календарь от таких вопросов закрывается.', emotion: 'friendly' as const, choices: ['Звучит уже неплохо.', 'А что тогда будем делать?'] },
  { text: 'Дадим тебе попробовать настоящие, только немного упрощённые задачи. Не экзамен и не ловушка: если что-то не выйдет, мир не рухнет. Максимум — серверная драматично мигнёт.', emotion: 'thinking' as const, choices: ['А как поймём, что мне подходит?'] },
  { text: 'По тому, что ты делаешь и к чему возвращаешься. Backend — про то, что работает за кулисами; Frontend — про интерфейсы; аналитика — про вопросы к данным. Пока без лекции на сорок слайдов, обещаю.', emotion: 'friendly' as const, choices: ['То есть профессию тест не угадывает?'] },
  { text: 'Именно. Профиль опирается на твои ответы в опросе и впечатления от заданий. Делиться ими можно по желанию. Пробуй, ошибайся, проси подсказки и меняй направление, если захочешь.', emotion: 'thinking' as const, choices: ['Что делать дальше?'] },
  { text: 'Загляни в любой корпус. Там наставник предложит дело. Ещё его можно взять в «Задачах» на телефоне. Открой телефон клавишей Tab или кнопкой справа внизу.', emotion: 'friendly' as const, choices: ['Пойду посмотрю.'] },
]

export function MentorIntro({ location, step, onStep, onComplete }: { location: NonNullable<ReturnType<typeof locationFor>>, step: number, onStep: (step: number | null) => void, onComplete: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [reply, setReply] = useState<string | null>(null)
  const line = mentorIntro[step]
  const finishWithReply = async () => {
    if (step < mentorIntro.length - 1) { setReply(null); onStep(step + 1); return }
    setBusy(true); setError('')
    try { await onComplete() } catch (cause) { setError(errorMessage(cause)); setBusy(false) }
  }
  if (reply !== null) return <Dialogue location={location} onClose={() => {}} scene={{ text: reply, speaker: 'player', busy, error, choices: [], advance: finishWithReply }} />
  return <Dialogue location={location} onClose={() => {}} scene={{ text: line.text, emotion: line.emotion, busy, error, choices: line.choices.map(text => ({ text, select: () => setReply(text) })) }} />
}

export function MentorConversation({ api, location, story, onStory, close, onQuestionnaire, onOpenProfile }: { api: ApiClient, location: NonNullable<ReturnType<typeof locationFor>>, quests: Quest[], story: { final_quest_unlocked: boolean, final_quest_completed: boolean } | null, onStory: (state: { final_quest_unlocked: boolean, final_quest_completed: boolean }) => void, onAwards: (items: Achievement[]) => void, close: () => void, onQuestionnaire: () => void, onOpenProfile: () => void }) {
  const [answer, setAnswer] = useState<string | null>(null)
  const [finalStage, setFinalStage] = useState(false)
  const [finalReply, setFinalReply] = useState<string | null>(null)
  const [finalDone, setFinalDone] = useState(false)
  const [greeted, setGreeted] = useState(false)
  const [greetingReply, setGreetingReply] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const topics = [
    ['Что это вообще за место?', 'Кампус-песочница. Тут дают попробовать работу разных IT-команд без собеседования и без вопроса про пять лет.'],
    ['Что мне сейчас делать?', 'Загляни в любой корпус и спроси наставника, какое дело можно взять. Все доступные дела есть и в «Задачах» на телефоне.'],
    ['Как выбрать направление?', 'Не выбирай навсегда. Возьми задачу, которая зацепила, и посмотри, хочется ли продолжить. Это надёжнее гадания по кофейной гуще.'],
    ['Что такое Backend?', 'Внутренняя кухня: данные, правила и сервисы. Если интерфейс — витрина, backend следит, чтобы за ней не жил один картон.'],
    ['Что такое Frontend?', 'То, с чем человек взаимодействует на экране. Хороший frontend делает сложное понятным и не прячет кнопку в кустах.'],
    ['Чем занимается аналитик?', 'Задаёт данным правильные вопросы и проверяет, не врёт ли красивый график. Графики умеют быть очень убедительными.'],
    ['Где посмотреть задания?', 'В телефоне, приложение «Задачи». Я специально не пересказываю список — телефон хотя бы не забывает названия.'],
    ['Как работает мой профиль?', 'В нём видно, какие задания ты пробовал. Если захочешь, добавь впечатления о них или ответь на вопросы опроса. Подробности есть в приложении «Профиль» на телефоне.'],
    ['Можно ли ошибаться?', 'Нужно. Ошибка — это наблюдение, иногда просто с очень громким интерфейсом.'],
  ] as const
  if (!greeted) {
    if (greetingReply) return <Dialogue location={location} onClose={close} scene={{ text: greetingReply, speaker: 'player', choices: [], advance: () => setGreeted(true) }} />
    return <Dialogue location={location} onClose={close} scene={{ text: 'Привет. Осваиваешься?', emotion: 'friendly', canExit: true, choices: [{ text: 'Понемногу. Что здесь можно попробовать?', select: () => setGreetingReply('Понемногу. Что здесь можно попробовать?') }, { text: 'Осваиваюсь. Есть совет новичку?', select: () => setGreetingReply('Осваиваюсь. Есть совет новичку?') }] }} />
  }
  if (greetingReply) return <Dialogue location={location} onClose={close} scene={{ text: 'Хорошее начало. Здесь не нужно выбирать профессию навсегда — лучше попробовать и посмотреть, что зацепит.', emotion: 'thinking', canExit: true, choices: [{ text: 'Покажи темы', select: () => setGreetingReply(null) }] }} />
  if (finalDone) return <Dialogue location={location} onClose={close} scene={{ text: 'Когда захочешь продолжить, открой «Что попробовать дальше» в профиле.', emotion: 'friendly', choices: [{ text: 'Открыть профиль', select: onOpenProfile }, { text: 'Вернуться в кампус', select: close }] }} />
  if (finalStage && story?.final_quest_unlocked && !story.final_quest_completed) {
    if (!finalReply) return <Dialogue location={location} onClose={close} scene={{ text: 'Ну что, как тебе кампус?', emotion: 'friendly', choices: [
      { text: 'Кажется, нашёл своё', select: () => setFinalReply('Здорово! Попробуй углубиться в занятие, которое зацепило.') },
      { text: 'Мне понравилось несколько задач', select: () => setFinalReply('Узнай, как устроена работа в направлениях, которые тебе понравились.') },
      { text: 'Пока не знаю', select: () => setFinalReply('Это нормально. Дай себе время и продолжай исследовать.') },
      { text: 'Меня кое-что удивило', select: () => setFinalReply('Можно узнать больше о профессии, которая тебя удивила.') },
    ] }} />
    return <Dialogue location={location} onClose={close} scene={{ text: `${finalReply} Твой следующий шаг в разделе «Что попробовать дальше» в профиле на телефоне.`, emotion: 'friendly', error, busy, choices: [{ text: 'Завершить разговор', select: () => { setBusy(true); setError(''); void api.completeFinalQuest().then(state => { setFinalDone(true); onStory(state); setBusy(false) }).catch(e => { setError(errorMessage(e)); setBusy(false) }) } }] }} />
  }
  if (answer) return <Dialogue location={location} onClose={close} onBack={() => setAnswer(null)} scene={{ text: answer, emotion: 'thinking', choices: [{ text: 'Ещё вопрос', select: () => setAnswer(null) }, ...(story?.final_quest_unlocked && !story.final_quest_completed ? [{ text: 'Подвести итоги путешествия', select: () => setFinalStage(true) }] : []), { text: 'До встречи', select: close }] }} />
  return <Dialogue location={location} onClose={close} scene={{ text: 'Ну что, куда сегодня заглянем? Вопросы принимаются, но ответы будут короче моей очереди на кофе.', emotion: 'friendly', canExit: true, choices: [...(story?.final_quest_unlocked && !story.final_quest_completed ? [{ text: 'Подвести итоги', select: () => setFinalStage(true) }] : []), { text: 'Опрос об интересах', select: onQuestionnaire }, ...topics.map(([q, a]) => ({ text: q, select: () => setAnswer(a) }))] }} />
}
