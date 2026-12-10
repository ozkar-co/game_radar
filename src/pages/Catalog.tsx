import { FormEvent, useEffect, useMemo, useState } from 'react'
import { api, Game, HistoryEntry, User } from '../api'

type Props = { user: User }

function sortGames(list: Game[]) {
  return [...list].sort((a, b) => {
    const ao = a.owner ? 0 : 1
    const bo = b.owner ? 0 : 1
    if (ao !== bo) return ao - bo
    return a.title.localeCompare(b.title, 'es')
  })
}

export default function Catalog({ user }: Props) {
  const [games, setGames] = useState<Game[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [assignGame, setAssignGame] = useState<Game | null>(null)
  const [historyGame, setHistoryGame] = useState<Game | null>(null)

  async function load(q = query) {
    try {
      const [{ games: g }, { users: u }] = await Promise.all([
        api.games(q),
        api.users(),
      ])
      setGames(sortGames(g))
      setUsers(u)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando')
    }
  }

  useEffect(() => {
    void load('')
  }, [])

  useEffect(() => {
    const t = setTimeout(() => {
      void load(query)
    }, 180)
    return () => clearTimeout(t)
  }, [query])

  const ownedCount = useMemo(
    () => games.filter((g) => g.owner).length,
    [games]
  )

  return (
    <main className="catalog">
      <section className="catalog-toolbar plastic-panel">
        <div className="search-wrap">
          <label className="sr-only" htmlFor="search">
            Buscar
          </label>
          <input
            id="search"
            className="search-input"
            placeholder="Buscar juego…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="toolbar-meta">
          <span className="stat-pill">
            {ownedCount}/{games.length} con dueño
          </span>
          <button
            type="button"
            className="btn btn-plastic"
            onClick={() => setShowAdd(true)}
          >
            + Añadir juego
          </button>
        </div>
      </section>

      {error && <p className="error-banner">{error}</p>}

      <section className="game-grid">
        {games.length === 0 ? (
          <p className="empty-state">
            No hay juegos todavía. Añade el primero.
          </p>
        ) : (
          games.map((game) => (
            <article
              key={game.id}
              className={`game-card plastic-panel plat-card-${game.platform}${game.owner ? ' has-owner' : ''}`}
            >
              <div className="cover-frame">
                <img
                  src={game.coverUrl || '/placeholder-cover.svg'}
                  alt=""
                  loading="lazy"
                  onError={(e) => {
                    ;(e.target as HTMLImageElement).src = '/placeholder-cover.svg'
                  }}
                />
                <span className={`plat-badge plat-${game.platform}`}>
                  {game.platform === 'switch1' ? 'Switch' : 'Switch 2'}
                </span>
              </div>
              <div className="game-body">
                <h2 className="game-title">{game.title}</h2>
                {game.owner ? (
                  <p className="owner-line">
                    Lo tiene <strong>{game.owner.displayName}</strong>
                    <br />
                    desde hace: <em>{game.heldFor}</em>
                  </p>
                ) : (
                  <p className="owner-line muted">Sin dueño registrado</p>
                )}
                <div className="card-actions">
                  <button
                    type="button"
                    className="btn btn-plastic btn-sm"
                    onClick={async () => {
                      const ok = window.confirm(
                        `¿Confirmas que TÚ tienes «${game.title}»?`
                      )
                      if (!ok) return
                      try {
                        const { game: updated } = await api.assign(
                          game.id,
                          user.id
                        )
                        setGames((prev) =>
                          sortGames(
                            prev.map((g) => (g.id === updated.id ? updated : g))
                          )
                        )
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Error al asignar'
                        )
                      }
                    }}
                  >
                    Yo lo tengo
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setAssignGame(game)}
                  >
                    Lo tiene…
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setHistoryGame(game)}
                  >
                    Historial
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {showAdd && (
        <AddGameModal
          onClose={() => setShowAdd(false)}
          onCreated={(game) => {
            setGames((prev) => sortGames([...prev, game]))
            setShowAdd(false)
          }}
        />
      )}

      {assignGame && (
        <AssignModal
          game={assignGame}
          users={users}
          onClose={() => setAssignGame(null)}
          onAssigned={(updated) => {
            setGames((prev) =>
              sortGames(prev.map((g) => (g.id === updated.id ? updated : g)))
            )
            setAssignGame(null)
          }}
        />
      )}

      {historyGame && (
        <HistoryModal
          game={historyGame}
          isSuperadmin={user.isSuperadmin}
          onClose={() => setHistoryGame(null)}
          onGameUpdated={(updated) => {
            setGames((prev) =>
              sortGames(prev.map((g) => (g.id === updated.id ? updated : g)))
            )
          }}
        />
      )}
    </main>
  )
}

type TitleEntry = { title: string; platform: 'switch1' | 'switch2' }

function AddGameModal({
  onClose,
  onCreated,
}: {
  onClose: () => void
  onCreated: (game: Game) => void
}) {
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState<'switch1' | 'switch2'>('switch1')
  const [titles, setTitles] = useState<TitleEntry[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // Servido desde public/titles.json en vivo (sin rebuild)
    fetch('/titles.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { games: [] }))
      .then((data) => setTitles(Array.isArray(data.games) ? data.games : []))
      .catch(() => setTitles([]))
  }, [])

  function onTitleChange(value: string) {
    setTitle(value)
    const hit = titles.find(
      (g) => g.title.toLowerCase() === value.trim().toLowerCase()
    )
    if (hit) setPlatform(hit.platform)
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { game } = await api.createGame({
        title: title.trim(),
        platform,
      })
      onCreated(game)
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
        <h2>Añadir juego</h2>
        {error && <p className="error-banner">{error}</p>}
        <label>
          Título
          <input
            list="popular-games"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            required
          />
          <datalist id="popular-games">
            {titles.map((g) => (
              <option key={`${g.platform}:${g.title}`} value={g.title} />
            ))}
          </datalist>
        </label>
        <label>
          Plataforma
          <select
            value={platform}
            onChange={(e) =>
              setPlatform(e.target.value as 'switch1' | 'switch2')
            }
          >
            <option value="switch1">Nintendo Switch</option>
            <option value="switch2">Nintendo Switch 2</option>
          </select>
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-plastic" disabled={busy}>
            {busy ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  )
}

function AssignModal({
  game,
  users,
  onClose,
  onAssigned,
}: {
  game: Game
  users: User[]
  onClose: () => void
  onAssigned: (game: Game) => void
}) {
  const [ownerUserId, setOwnerUserId] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!ownerUserId) {
      setError('Selecciona un usuario')
      return
    }
    setBusy(true)
    setError('')
    try {
      const { game: updated } = await api.assign(game.id, Number(ownerUserId))
      onAssigned(updated)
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
        <h2>Lo tiene…</h2>
        <p className="modal-game">{game.title}</p>
        {error && <p className="error-banner">{error}</p>}
        <label>
          Usuario
          <select
            value={ownerUserId}
            onChange={(e) => setOwnerUserId(e.target.value)}
            required
          >
            <option value="" disabled>
              Selecciona un usuario
            </option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName} (@{u.username})
              </option>
            ))}
          </select>
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            className="btn btn-plastic"
            disabled={busy || !ownerUserId}
          >
            {busy ? 'Registrando…' : 'Confirmar'}
          </button>
        </div>
      </form>
    </div>
  )
}

function HistoryModal({
  game,
  isSuperadmin,
  onClose,
  onGameUpdated,
}: {
  game: Game
  isSuperadmin: boolean
  onClose: () => void
  onGameUpdated: (game: Game) => void
}) {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    api
      .history(game.id)
      .then((r) => setHistory(r.history))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Error historial')
      )
  }, [game.id])

  async function removeEntry(entry: HistoryEntry) {
    const ok = window.confirm(
      `¿Eliminar del historial a ${entry.owner.displayName}?`
    )
    if (!ok) return
    setBusyId(entry.id)
    setError('')
    try {
      const { game: updated, history: next } = await api.deleteHistory(
        game.id,
        entry.id
      )
      setHistory(next)
      onGameUpdated(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal plastic-panel history-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Historial</h2>
        <p className="modal-game">{game.title}</p>
        {error && <p className="error-banner">{error}</p>}
        {!history && !error && <p>Cargando…</p>}
        {history && history.length === 0 && (
          <p className="muted">Todavía no hay posesiones.</p>
        )}
        {history && history.length > 0 && (
          <ol className="history-list">
            {history.map((h, i) => (
              <li key={h.id}>
                <div className="history-row">
                  <div className="history-text">
                    <strong>{h.owner.displayName}</strong>
                    <span>
                      desde hace: <em>{h.heldFor}</em>
                    </span>
                    <span className="muted">
                      registrado por {h.assignedBy.displayName}
                      {i === 0 ? ' · primera posesión' : ''}
                    </span>
                  </div>
                  {isSuperadmin && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busyId === h.id}
                      onClick={() => void removeEntry(h)}
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-plastic" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
