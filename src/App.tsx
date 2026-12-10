import { useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes } from 'react-router-dom'
import { api, User } from './api'
import Login from './pages/Login'
import Catalog from './pages/Catalog'
import AdminUsers from './pages/AdminUsers'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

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
    </div>
  )
}
