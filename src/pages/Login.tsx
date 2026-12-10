import { FormEvent, useState } from 'react'
import { api, User } from '../api'

type Props = { onLogin: (user: User) => void }

export default function Login({ onLogin }: Props) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { user } = await api.login(username.trim(), password)
      onLogin(user)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de login')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-hero">
        <p className="issue-stamp">{`OZKR's`}</p>
        <h1 className="login-brand">GAME RADAR</h1>
        <p className="login-sub">
          El fanzine de quién tiene el cartucho físico.
        </p>
      </div>
      <form className="login-card plastic-panel" onSubmit={submit}>
        <h2>Acceso</h2>
        {error && <p className="error-banner">{error}</p>}
        <label>
          Usuario
          <input
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
          />
        </label>
        <label>
          Contraseña
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <button className="btn btn-plastic btn-block" disabled={busy} type="submit">
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
      </form>
    </div>
  )
}
