import { useState, type SubmitEvent } from 'react'
import { ApiError } from '../../shared/api/client'
import { errorMessage } from '../../shared/api/errorMessage'

export function AuthScreen({ register, onSubmit }: { register: boolean, onSubmit: (email: string, password: string, register: boolean) => Promise<void> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setBusy(true)
    try { await onSubmit(email, password, register) }
    catch (cause) { setError(cause instanceof ApiError && cause.status === 401 ? 'Неверный адрес электронной почты или пароль.' : errorMessage(cause)) }
    finally { setBusy(false) }
  }
  return <main className="auth-layout">
    <div className="auth-intro"><span className="eyebrow">Профориентационная игра</span><h1>ТвойВыбор.exe</h1><p>Исследуйте IT-направления и наблюдайте, как ваши решения формируют профиль интересов.</p></div>
    <form className="panel auth-form" onSubmit={submit}>
      <h2>{register ? 'Создать аккаунт' : 'Войти в игру'}</h2>
      <label>Электронная почта<input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
      <label>Пароль<input type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 8 : undefined} required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit" disabled={busy}>{busy ? 'Подождите…' : register ? 'Зарегистрироваться' : 'Войти'}</button>
      <p>{register ? 'Уже есть аккаунт?' : 'Нет аккаунта?'} <a href={register ? '#/login' : '#/register'} onClick={() => setError('')}>{register ? 'Войти' : 'Зарегистрироваться'}</a></p>
    </form>
  </main>
}
