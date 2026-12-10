import { FormEvent, useEffect, useMemo, useState } from 'react'
import { api, Game, HistoryEntry, User } from '../api'

type Props = { user: User }

function sortGames(list: Game[]) {
  return [...list].sort((a, b) => {
    const ao = a.owner ? 0 : 1
    const bo = b.owner ? 0 : 1
    if (ao !== bo) return ao - bo
    const byTitle = a.title.localeCompare(b.title, 'es')
    if (byTitle !== 0) return byTitle
    if (a.platform !== b.platform) return a.platform.localeCompare(b.platform)
    return a.id - b.id
  })
}

function copyKey(game: Pick<Game, 'title' | 'platform'>) {
  return `${game.platform}|${game.title.trim().toLowerCase()}`
}

/** 1-based index among same title+platform; null if it's the only copy. */
function buildCopyIndex(games: Game[]): Map<number, number> {
  const groups = new Map<string, Game[]>()
  for (const g of games) {
    const key = copyKey(g)
    const list = groups.get(key)
    if (list) list.push(g)
    else groups.set(key, [g])
  }
  const indexes = new Map<number, number>()
  for (const list of groups.values()) {
    if (list.length < 2) continue
    list
      .slice()
      .sort((a, b) => a.id - b.id)
      .forEach((g, i) => indexes.set(g.id, i + 1))
  }
  return indexes
}

export default function Catalog({ user }: Props) {
  const [games, setGames] = useState<Game[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [assignGame, setAssignGame] = useState<Game | null>(null)
  const [historyGame, setHistoryGame] = useState<Game | null>(null)
  const [claimGame, setClaimGame] = useState<Game | null>(null)
  const [claimBusy, setClaimBusy] = useState(false)
  const [ownerFilter, setOwnerFilter] = useState('all')

  const copyIndexById = useMemo(() => buildCopyIndex(games), [games])

  const visibleGames = useMemo(() => {
    if (ownerFilter === 'all') return games
    if (ownerFilter === 'none') return games.filter((g) => !g.owner)
    if (ownerFilter === 'my-original') {
      return games.filter((g) => g.originalOwner?.id === user.id)
    }
    const ownerId = Number(ownerFilter)
    return games.filter((g) => g.owner?.id === ownerId)
  }, [games, ownerFilter, user.id])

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
    () => visibleGames.filter((g) => g.owner).length,
    [visibleGames]
  )

  const ownerOptions = useMemo(
    () =>
      [...users].sort((a, b) =>
        a.displayName.localeCompare(b.displayName, 'es')
      ),
    [users]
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
        <div className="owner-filter-wrap">
          <label className="sr-only" htmlFor="owner-filter">
            Filtrar por dueño
          </label>
          <select
            id="owner-filter"
            className="owner-filter"
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
          >
            <option value="all">Quién lo tiene: todos</option>
            <option value="none">Sin dueño</option>
            <option value="my-original">¿Quién tiene mis juegos?</option>
            {ownerOptions.map((u) => (
              <option key={u.id} value={String(u.id)}>
                {u.displayName}
              </option>
            ))}
          </select>
        </div>
        <div className="toolbar-meta">
          <span className="stat-pill">
            {ownedCount}/{visibleGames.length} con dueño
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
        {visibleGames.length === 0 ? (
          <p className="empty-state">
            {games.length === 0
              ? 'No hay juegos todavía. Añade el primero.'
              : 'Ningún juego con ese filtro.'}
          </p>
        ) : (
          visibleGames.map((game) => {
            const copyN = copyIndexById.get(game.id)
            return (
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
                      ;(e.target as HTMLImageElement).src =
                        '/placeholder-cover.svg'
                    }}
                  />
                  <span className={`plat-badge plat-${game.platform}`}>
                    {game.platform === 'switch1' ? 'Switch' : 'Switch 2'}
                  </span>
                  {copyN != null && (
                    <span className="copy-badge">Copia {copyN}</span>
                  )}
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
                  {game.originalOwner && (
                    <p className="owner-line original-line">
                      Dueño original:{' '}
                      <strong>{game.originalOwner.displayName}</strong>
                    </p>
                  )}
                  <div className="card-actions">
                    <button
                      type="button"
                      className="btn btn-plastic btn-sm"
                      onClick={() => setClaimGame(game)}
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
            )
          })
        )}
      </section>

      {showAdd && (
        <AddGameModal
          existingGames={games}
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
          copyN={copyIndexById.get(assignGame.id)}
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
          copyN={copyIndexById.get(historyGame.id)}
          isSuperadmin={user.isSuperadmin}
          onClose={() => setHistoryGame(null)}
          onGameUpdated={(updated) => {
            setHistoryGame(updated)
            setGames((prev) =>
              sortGames(prev.map((g) => (g.id === updated.id ? updated : g)))
            )
          }}
          onGameDeleted={(id) => {
            setGames((prev) => prev.filter((g) => g.id !== id))
            setHistoryGame(null)
          }}
        />
      )}

      {claimGame && (
        <ConfirmModal
          title="¿Lo tienes tú?"
          message={
            copyIndexById.has(claimGame.id)
              ? `Se registrará que tú tienes la copia ${copyIndexById.get(claimGame.id)} de «${claimGame.title}».`
              : `Se registrará que tú tienes «${claimGame.title}».`
          }
          confirmLabel={claimBusy ? 'Registrando…' : 'Sí, lo tengo'}
          busy={claimBusy}
          onCancel={() => setClaimGame(null)}
          onConfirm={async () => {
            setClaimBusy(true)
            setError('')
            try {
              const { game: updated } = await api.assign(claimGame.id, user.id)
              setGames((prev) =>
                sortGames(prev.map((g) => (g.id === updated.id ? updated : g)))
              )
              setClaimGame(null)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Error al asignar')
              setClaimGame(null)
            } finally {
              setClaimBusy(false)
            }
          }}
        />
      )}
    </main>
  )
}

function ConfirmModal({
  title,
  message,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  busy = false,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  confirmLabel?: string
  cancelLabel?: string
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  return (
    <div className="modal-backdrop" onClick={onCancel}>
      <div
        className="modal plastic-panel confirm-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
      >
        <h2 id="confirm-title">{title}</h2>
        <p className="confirm-message">{message}</p>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-plastic"
            onClick={onConfirm}
            disabled={busy}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}

type TitleEntry = { title: string; platform: 'switch1' | 'switch2' }

function AddGameModal({
  existingGames,
  onClose,
  onCreated,
}: {
  existingGames: Game[]
  onClose: () => void
  onCreated: (game: Game) => void
}) {
  const [title, setTitle] = useState('')
  const [platform, setPlatform] = useState<'switch1' | 'switch2'>('switch1')
  const [titles, setTitles] = useState<TitleEntry[]>([])
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    // Servido desde public/titles.json en vivo (sin rebuild)
    fetch('/titles.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { games: [] }))
      .then((data) => setTitles(Array.isArray(data.games) ? data.games : []))
      .catch(() => setTitles([]))
  }, [])

  const suggestions = useMemo(() => {
    const q = title.trim().toLowerCase()
    if (q.length < 2) return []
    const starts: TitleEntry[] = []
    const contains: TitleEntry[] = []
    for (const g of titles) {
      const t = g.title.toLowerCase()
      if (t === q) continue
      if (t.startsWith(q)) starts.push(g)
      else if (t.includes(q)) contains.push(g)
      if (starts.length + contains.length >= 40) break
    }
    return [...starts, ...contains].slice(0, 25)
  }, [title, titles])

  const existingCopyCount = useMemo(() => {
    const key = `${platform}|${title.trim().toLowerCase()}`
    if (!title.trim()) return 0
    return existingGames.filter((g) => copyKey(g) === key).length
  }, [existingGames, platform, title])

  function pickTitle(entry: TitleEntry) {
    setTitle(entry.title)
    setPlatform(entry.platform)
    setShowSuggestions(false)
  }

  function onTitleChange(value: string) {
    setTitle(value)
    setShowSuggestions(true)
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
        <label className="title-suggest-label">
          Título
          <input
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            onFocus={() => setShowSuggestions(true)}
            onBlur={() => {
              // delay so click on suggestion registers
              window.setTimeout(() => setShowSuggestions(false), 150)
            }}
            autoComplete="off"
            required
          />
          {showSuggestions && suggestions.length > 0 && (
            <ul className="title-suggestions" role="listbox">
              {suggestions.map((g) => (
                <li key={`${g.platform}:${g.title}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pickTitle(g)}
                  >
                    <span>{g.title}</span>
                    <span className="muted">
                      {g.platform === 'switch2' ? 'Switch 2' : 'Switch'}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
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
        {existingCopyCount > 0 && (
          <p className="copy-hint">
            Ya hay {existingCopyCount}{' '}
            {existingCopyCount === 1 ? 'copia' : 'copias'} de este título. Se
            añadirá otra tarjeta independiente.
          </p>
        )}
        <div className="modal-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-plastic" disabled={busy}>
            {busy
              ? 'Guardando…'
              : existingCopyCount > 0
                ? 'Añadir otra copia'
                : 'Guardar'}
          </button>
        </div>
      </form>
    </div>
  )
}

function AssignModal({
  game,
  copyN,
  users,
  onClose,
  onAssigned,
}: {
  game: Game
  copyN?: number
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
        <p className="modal-game">
          {game.title}
          {copyN != null ? ` · Copia ${copyN}` : ''}
        </p>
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
                {u.displayName}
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

const CLAIM_VIDEO_ID = 'C5rYWDBhUBc'

function HistoryModal({
  game,
  copyN,
  isSuperadmin,
  onClose,
  onGameUpdated,
  onGameDeleted,
}: {
  game: Game
  copyN?: number
  isSuperadmin: boolean
  onClose: () => void
  onGameUpdated: (game: Game) => void
  onGameDeleted: (gameId: number) => void
}) {
  const [history, setHistory] = useState<HistoryEntry[] | null>(null)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<HistoryEntry | null>(null)
  const [pendingDeleteGame, setPendingDeleteGame] = useState(false)
  const [deleteGameBusy, setDeleteGameBusy] = useState(false)
  const [pendingClaim, setPendingClaim] = useState(false)
  const [claimBusy, setClaimBusy] = useState(false)
  const [showClaimVideo, setShowClaimVideo] = useState(false)

  useEffect(() => {
    api
      .history(game.id)
      .then((r) => setHistory(r.history))
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Error historial')
      )
  }, [game.id])

  async function confirmDelete() {
    if (!pendingDelete) return
    const entry = pendingDelete
    setBusyId(entry.id)
    setError('')
    try {
      const { game: updated, history: next } = await api.deleteHistory(
        game.id,
        entry.id
      )
      setHistory(next)
      onGameUpdated(updated)
      setPendingDelete(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al eliminar')
      setPendingDelete(null)
    } finally {
      setBusyId(null)
    }
  }

  const canClaimOriginal = !game.originalOwner

  return (
    <>
      <div className="modal-backdrop" onClick={onClose}>
        <div
          className="modal plastic-panel history-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <h2>Historial</h2>
          <p className="modal-game">
            {game.title}
            {copyN != null ? ` · Copia ${copyN}` : ''}
          </p>
          {game.originalOwner && (
            <p className="original-banner">
              Dueño original: <strong>{game.originalOwner.displayName}</strong>
            </p>
          )}
          {error && <p className="error-banner">{error}</p>}
          {!history && !error && <p>Cargando…</p>}
          {history && history.length === 0 && (
            <p className="muted">Todavía no hay movimientos.</p>
          )}
          {history && history.length > 0 && (
            <ol className="history-list">
              {history.map((h) => (
                <li
                  key={h.id}
                  className={h.kind === 'original' ? 'history-original' : ''}
                >
                  <div className="history-row">
                    <div className="history-text">
                      {h.kind === 'original' ? (
                        <>
                          <strong>{h.owner.displayName}</strong>
                          <span>
                            lo marcó como suyo
                          </span>
                          <span className="muted">dueño original</span>
                        </>
                      ) : (
                        <>
                          <strong>{h.owner.displayName}</strong>
                          <span>
                            desde hace: <em>{h.heldFor}</em>
                          </span>
                          <span className="muted">
                            registrado por {h.assignedBy.displayName}
                            {h.isFirst ? ' · primera posesión' : ''}
                          </span>
                        </>
                      )}
                    </div>
                    {isSuperadmin && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm history-delete"
                        disabled={busyId === h.id}
                        onClick={() => setPendingDelete(h)}
                      >
                        Eliminar
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
          <div className="modal-actions modal-actions-split">
            <div className="modal-actions-left">
              {canClaimOriginal && (
                <button
                  type="button"
                  className="btn btn-plastic"
                  onClick={() => setPendingClaim(true)}
                >
                  Es mío
                </button>
              )}
              {isSuperadmin && (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setPendingDeleteGame(true)}
                >
                  Borrar copia
                </button>
              )}
            </div>
            <button type="button" className="btn btn-plastic" onClick={onClose}>
              Cerrar
            </button>
          </div>
        </div>
      </div>

      {pendingClaim && (
        <ConfirmModal
          title="¿Es tuyo?"
          message={`Vas a marcar esta copia de «${game.title}» como tuya (dueño original). Solo una persona puede hacerlo en esta copia.`}
          confirmLabel={claimBusy ? 'Marcando…' : 'Sí, es mío'}
          busy={claimBusy}
          onCancel={() => setPendingClaim(false)}
          onConfirm={async () => {
            setClaimBusy(true)
            setError('')
            try {
              const { game: updated, history: next } = await api.claimOriginal(
                game.id
              )
              setHistory(next)
              onGameUpdated(updated)
              setPendingClaim(false)
              setShowClaimVideo(true)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Error al marcar')
              setPendingClaim(false)
            } finally {
              setClaimBusy(false)
            }
          }}
        />
      )}

      {showClaimVideo && (
        <VideoModal
          title="¡Marcado!"
          videoId={CLAIM_VIDEO_ID}
          onClose={() => setShowClaimVideo(false)}
        />
      )}

      {pendingDelete && (
        <ConfirmModal
          title="Eliminar registro"
          message={
            pendingDelete.kind === 'original'
              ? `Se quitará el marcado de dueño original de ${pendingDelete.owner.displayName}. Esta copia quedará libre para volver a marcarse.`
              : `Se quitará del historial la posesión de ${pendingDelete.owner.displayName}.`
          }
          confirmLabel={busyId ? 'Eliminando…' : 'Eliminar'}
          busy={busyId != null}
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDelete()}
        />
      )}

      {pendingDeleteGame && (
        <ConfirmModal
          title="Borrar copia"
          message={`Se eliminará esta copia de «${game.title}» y todo su historial. Las demás copias no se tocan. No se puede deshacer.`}
          confirmLabel={deleteGameBusy ? 'Borrando…' : 'Borrar copia'}
          busy={deleteGameBusy}
          onCancel={() => setPendingDeleteGame(false)}
          onConfirm={async () => {
            setDeleteGameBusy(true)
            setError('')
            try {
              await api.deleteGame(game.id)
              onGameDeleted(game.id)
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Error al borrar')
              setPendingDeleteGame(false)
            } finally {
              setDeleteGameBusy(false)
            }
          }}
        />
      )}
    </>
  )
}

function VideoModal({
  title,
  videoId,
  onClose,
}: {
  title: string
  videoId: string
  onClose: () => void
}) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal plastic-panel video-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <h2>{title}</h2>
        <div className="video-frame">
          <iframe
            title={title}
            src={`https://www.youtube.com/embed/${videoId}?autoplay=1&rel=0`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-plastic" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  )
}
