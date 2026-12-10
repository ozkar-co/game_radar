import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { api, User } from './api'
import Login from './pages/Login'
import Catalog from './pages/Catalog'
import AdminUsers from './pages/AdminUsers'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [showPassword, setShowPassword] = useState(false)

  useEffect(() => {
    api
      .me()
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="boot-screen">
        <div className="boot-cart">GAME RADAR</div>
        <p>Cargando cartuchos…</p>
      </div>
    )
  }

  if (!user) {
    return <Login onLogin={setUser} />
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <span className="brand-mark">GR</span>
          <div>
            <h1 className="brand-title">Game Radar</h1>
            <p className="brand-tag">Cartuchos Switch · quién lo tiene</p>
          </div>
        </div>
        <div className="topbar-actions">
          <span className="whoami">{user.displayName}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setShowPassword(true)}
          >
            Contraseña
          </button>
          {user.isSuperadmin && (
            <Link className="btn btn-plastic btn-sm" to="/admin">
              Usuarios
            </Link>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={async () => {
              await api.logout()
              setUser(null)
            }}
          >
            Salir
          </button>
        </div>
      </header>
      <Routes>
        <Route path="/" element={<Catalog user={user} />} />
        <Route
          path="/admin"
          element={
            user.isSuperadmin ? <AdminUsers /> : <Navigate to="/" replace />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {showPassword && (
        <ChangePasswordModal onClose={() => setShowPassword(false)} />
      )}
    </div>
  )
}

function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setOk('')
    if (newPassword !== confirm) {
      setError('La confirmación no coincide')
      return
    }
    setBusy(true)
    try {
      await api.changePassword(currentPassword, newPassword)
      setOk('Contraseña actualizada')
      setCurrentPassword('')
      setNewPassword('')
      setConfirm('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal plastic-panel"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2>Cambiar contraseña</h2>
        {error && <p className="error-banner">{error}</p>}
        {ok && <p className="ok-banner">{ok}</p>}
        <label>
          Contraseña actual
          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </label>
        <label>
          Contraseña nueva
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
            minLength={4}
          />
        </label>
        <label>
          Confirmar nueva
          <input
            type="password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
            minLength={4}
          />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cerrar
          </button>
          <button type="submit" className="btn btn-plastic" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  )
}
