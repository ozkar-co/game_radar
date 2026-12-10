import { FormEvent, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, User } from '../api'

export default function AdminUsers() {
  const [users, setUsers] = useState<User[]>([])
  const [error, setError] = useState('')
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [resetId, setResetId] = useState<number | null>(null)
  const [resetPassword, setResetPassword] = useState('')
  const [msg, setMsg] = useState('')

  async function load() {
    try {
      const { users: u } = await api.users()
      setUsers(u)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  useEffect(() => {
    void load()
  }, [])

  async function createUser(e: FormEvent) {
    e.preventDefault()
    setError('')
    setMsg('')
    try {
      await api.createUser({
        username: username.trim(),
        displayName: displayName.trim(),
        password,
      })
      setUsername('')
      setDisplayName('')
      setPassword('')
      setMsg('Usuario creado. Pásale la clave por interno.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  async function doReset(e: FormEvent) {
    e.preventDefault()
    if (resetId == null) return
    setError('')
    setMsg('')
    try {
      await api.resetPassword(resetId, resetPassword)
      setResetPassword('')
      setResetId(null)
      setMsg('Password reseteada. Pásala por interno.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    }
  }

  return (
    <main className="admin-page">
      <div className="admin-head">
        <Link className="btn btn-ghost btn-sm" to="/">
          ← Catálogo
        </Link>
        <h2 className="section-title">Usuarios</h2>
      </div>

      {error && <p className="error-banner">{error}</p>}
      {msg && <p className="ok-banner">{msg}</p>}

      <section className="plastic-panel admin-panel">
        <h3>Crear usuario</h3>
        <form className="admin-form" onSubmit={createUser}>
          <label>
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label>
            Display name
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              required
            />
          </label>
          <label>
            Password inicial
            <input
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={4}
            />
          </label>
          <button type="submit" className="btn btn-plastic">
            Crear
          </button>
        </form>
      </section>

      <section className="plastic-panel admin-panel">
        <h3>Lista</h3>
        <ul className="user-list">
          {users.map((u) => (
            <li key={u.id}>
              <div>
                <strong>{u.displayName}</strong>
                <span className="muted">
                  @{u.username}
                  {u.isSuperadmin ? ' · Super Admin' : ''}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setResetId(u.id)
                  setResetPassword('')
                }}
              >
                Reset password
              </button>
            </li>
          ))}
        </ul>
      </section>

      {resetId != null && (
        <div className="modal-backdrop" onClick={() => setResetId(null)}>
          <form
            className="modal plastic-panel"
            onClick={(e) => e.stopPropagation()}
            onSubmit={doReset}
          >
            <h2>Nueva password</h2>
            <p className="muted">
              {users.find((u) => u.id === resetId)?.displayName}
            </p>
            <label>
              Password
              <input
                type="text"
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                required
                minLength={4}
                autoFocus
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setResetId(null)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-plastic">
                Guardar
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  )
}
