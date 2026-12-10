import { Router } from 'express';
import { requireAuth, requireSuperadmin } from '../auth.js';
import { getDb, withTransaction } from '../db.js';
import { coverUrlForTitle } from '../covers.js';
import { heldForLabel } from '../heldFor.js';

const router = Router();

function mapGame(row) {
  const hasOwner = row.owner_user_id != null;
  const hasOriginal = row.original_owner_user_id != null;
  return {
    id: row.id,
    title: row.title,
    platform: row.platform,
    coverUrl: coverUrlForTitle(row.title),
    owner: hasOwner
      ? { id: row.owner_user_id, displayName: row.owner_display_name }
      : null,
    originalOwner: hasOriginal
      ? {
          id: row.original_owner_user_id,
          displayName: row.original_owner_display_name,
        }
      : null,
    assignedAt: row.assigned_at,
    heldFor: hasOwner
      ? heldForLabel(row.assigned_at, row.history_count === 1)
      : null,
    createdBy: row.created_by,
    createdAt: row.created_at,
    historyCount: row.history_count,
  };
}

function mapHistoryRows(rows) {
  let possessionIndex = 0;
  return rows.map((r) => {
    const kind = r.kind || 'possession';
    const isOriginal = kind === 'original';
    const isFirstPossession = !isOriginal && possessionIndex === 0;
    if (!isOriginal) possessionIndex += 1;
    return {
      id: r.id,
      kind,
      owner: { id: r.owner_user_id, displayName: r.owner_display_name },
      assignedBy: {
        id: r.assigned_by,
        displayName: r.assigned_by_display_name,
      },
      assignedAt: r.assigned_at,
      heldFor: isOriginal
        ? null
        : heldForLabel(r.assigned_at, isFirstPossession),
      isFirst: isFirstPossession,
    };
  });
}

function loadHistory(gameId) {
  return getDb()
    .prepare(
      `SELECT h.*,
              ou.display_name AS owner_display_name,
              ab.display_name AS assigned_by_display_name
       FROM ownership_history h
       JOIN users ou ON ou.id = h.owner_user_id
       JOIN users ab ON ab.id = h.assigned_by
       WHERE h.game_id = ?
       ORDER BY h.id ASC`
    )
    .all(gameId);
}

const gameSelect = `
  SELECT g.*,
         ou.display_name AS owner_display_name,
         oo.display_name AS original_owner_display_name,
         (SELECT COUNT(*) FROM ownership_history h
           WHERE h.game_id = g.id
             AND IFNULL(h.kind, 'possession') = 'possession') AS history_count
  FROM games g
  LEFT JOIN users ou ON ou.id = g.owner_user_id
  LEFT JOIN users oo ON oo.id = g.original_owner_user_id
`;

router.get('/', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  let rows;
  if (q) {
    rows = getDb()
      .prepare(
        `${gameSelect}
         WHERE g.title LIKE ? COLLATE NOCASE
         ORDER BY (g.owner_user_id IS NULL), g.title COLLATE NOCASE`
      )
      .all(`%${q}%`);
  } else {
    rows = getDb()
      .prepare(
        `${gameSelect}
         ORDER BY (g.owner_user_id IS NULL), g.title COLLATE NOCASE`
      )
      .all();
  }
  res.json({ games: rows.map(mapGame) });
});

router.post('/', requireAuth, (req, res) => {
  const { title, platform } = req.body || {};
  if (!title?.trim()) {
    return res.status(400).json({ error: 'title requerido' });
  }
  if (platform !== 'switch1' && platform !== 'switch2') {
    return res.status(400).json({ error: 'platform debe ser switch1 o switch2' });
  }

  const result = getDb()
    .prepare(
      `INSERT INTO games (title, platform, created_by)
       VALUES (?, ?, ?)`
    )
    .run(String(title).trim(), platform, req.session.userId);

  const gameId = Number(result.lastInsertRowid);
  const row = getDb().prepare(`${gameSelect} WHERE g.id = ?`).get(gameId);
  res.status(201).json({ game: mapGame(row) });
});

router.post('/:id/assign', requireAuth, (req, res) => {
  const gameId = Number(req.params.id);
  const ownerUserId = Number(req.body?.ownerUserId);
  if (!ownerUserId) {
    return res.status(400).json({ error: 'ownerUserId requerido' });
  }

  const game = getDb()
    .prepare('SELECT id, owner_user_id FROM games WHERE id = ?')
    .get(gameId);
  if (!game) return res.status(404).json({ error: 'Juego no encontrado' });

  // Misma persona que ya lo tiene: no historial ni reset de "desde hace"
  if (game.owner_user_id === ownerUserId) {
    const row = getDb().prepare(`${gameSelect} WHERE g.id = ?`).get(gameId);
    return res.json({ game: mapGame(row) });
  }

  const owner = getDb()
    .prepare('SELECT id FROM users WHERE id = ?')
    .get(ownerUserId);
  if (!owner) return res.status(400).json({ error: 'Usuario dueño no existe' });

  withTransaction(() => {
    getDb()
      .prepare(
        `INSERT INTO ownership_history (game_id, owner_user_id, assigned_by, kind)
         VALUES (?, ?, ?, 'possession')`
      )
      .run(gameId, ownerUserId, req.session.userId);

    getDb()
      .prepare(
        `UPDATE games
         SET owner_user_id = ?, assigned_at = datetime('now')
         WHERE id = ?`
      )
      .run(ownerUserId, gameId);
  });

  const row = getDb().prepare(`${gameSelect} WHERE g.id = ?`).get(gameId);
  res.json({ game: mapGame(row) });
});

router.post('/:id/claim-original', requireAuth, (req, res) => {
  const gameId = Number(req.params.id);
  const userId = req.session.userId;

  const game = getDb()
    .prepare('SELECT id, original_owner_user_id FROM games WHERE id = ?')
    .get(gameId);
  if (!game) return res.status(404).json({ error: 'Juego no encontrado' });
  if (game.original_owner_user_id != null) {
    return res
      .status(409)
      .json({ error: 'Esta copia ya tiene dueño original' });
  }

  withTransaction(() => {
    getDb()
      .prepare(
        `INSERT INTO ownership_history (game_id, owner_user_id, assigned_by, kind)
         VALUES (?, ?, ?, 'original')`
      )
      .run(gameId, userId, userId);

    getDb()
      .prepare(
        `UPDATE games SET original_owner_user_id = ? WHERE id = ?`
      )
      .run(userId, gameId);
  });

  const row = getDb().prepare(`${gameSelect} WHERE g.id = ?`).get(gameId);
  res.json({
    game: mapGame(row),
    history: mapHistoryRows(loadHistory(gameId)),
  });
});

router.delete('/:id', requireSuperadmin, (req, res) => {
  const gameId = Number(req.params.id);
  const game = getDb().prepare('SELECT id FROM games WHERE id = ?').get(gameId);
  if (!game) return res.status(404).json({ error: 'Juego no encontrado' });

  withTransaction(() => {
    getDb()
      .prepare('DELETE FROM ownership_history WHERE game_id = ?')
      .run(gameId);
    getDb().prepare('DELETE FROM games WHERE id = ?').run(gameId);
  });

  res.json({ ok: true });
});

router.get('/:id/history', requireAuth, (req, res) => {
  const gameId = Number(req.params.id);
  const game = getDb().prepare('SELECT id, title FROM games WHERE id = ?').get(gameId);
  if (!game) return res.status(404).json({ error: 'Juego no encontrado' });

  res.json({
    gameId,
    title: game.title,
    history: mapHistoryRows(loadHistory(gameId)),
  });
});

router.delete('/:id/history/:historyId', requireSuperadmin, (req, res) => {
  const gameId = Number(req.params.id);
  const historyId = Number(req.params.historyId);

  const entry = getDb()
    .prepare(
      'SELECT id, kind FROM ownership_history WHERE id = ? AND game_id = ?'
    )
    .get(historyId, gameId);
  if (!entry) {
    return res.status(404).json({ error: 'Registro de historial no encontrado' });
  }

  const kind = entry.kind || 'possession';

  withTransaction(() => {
    getDb()
      .prepare('DELETE FROM ownership_history WHERE id = ?')
      .run(historyId);

    if (kind === 'original') {
      getDb()
        .prepare(
          `UPDATE games SET original_owner_user_id = NULL WHERE id = ?`
        )
        .run(gameId);
    } else {
      const latest = getDb()
        .prepare(
          `SELECT owner_user_id, assigned_at
           FROM ownership_history
           WHERE game_id = ?
             AND IFNULL(kind, 'possession') = 'possession'
           ORDER BY id DESC
           LIMIT 1`
        )
        .get(gameId);

      if (latest) {
        getDb()
          .prepare(
            `UPDATE games
             SET owner_user_id = ?, assigned_at = ?
             WHERE id = ?`
          )
          .run(latest.owner_user_id, latest.assigned_at, gameId);
      } else {
        getDb()
          .prepare(
            `UPDATE games
             SET owner_user_id = NULL, assigned_at = NULL
             WHERE id = ?`
          )
          .run(gameId);
      }
    }
  });

  const row = getDb().prepare(`${gameSelect} WHERE g.id = ?`).get(gameId);
  res.json({
    game: mapGame(row),
    history: mapHistoryRows(loadHistory(gameId)),
  });
});

export default router;
