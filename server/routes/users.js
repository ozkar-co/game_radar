import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { requireAuth, requireSuperadmin } from '../auth.js';
import { getDb, publicUser } from '../db.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const rows = getDb()
    .prepare(
      `SELECT id, username, display_name, is_superadmin, created_at
       FROM users ORDER BY display_name COLLATE NOCASE`
    )
    .all();
  res.json({
    users: rows.map((r) => ({
      ...publicUser(r),
      createdAt: r.created_at,
    })),
  });
});

router.post('/', requireSuperadmin, (req, res) => {
  const { username, displayName, password } = req.body || {};
  if (!username?.trim() || !displayName?.trim() || !password) {
    return res
      .status(400)
      .json({ error: 'username, displayName y password son requeridos' });
  }
  if (String(password).length < 4) {
    return res.status(400).json({ error: 'Password demasiado corta' });
  }

  const hash = bcrypt.hashSync(String(password), 10);
  try {
    const result = getDb()
      .prepare(
        `INSERT INTO users (username, password_hash, display_name, is_superadmin)
         VALUES (?, ?, ?, 0)`
      )
      .run(String(username).trim(), hash, String(displayName).trim());

    const row = getDb()
      .prepare('SELECT * FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    res.status(201).json({ user: publicUser(row) });
  } catch (err) {
    if (String(err.message).includes('UNIQUE')) {
      return res.status(409).json({ error: 'Ese username ya existe' });
    }
    throw err;
  }
});

router.post('/me/password', requireAuth, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res
      .status(400)
      .json({ error: 'currentPassword y newPassword son requeridos' });
  }
  if (String(newPassword).length < 4) {
    return res.status(400).json({ error: 'Password nueva demasiado corta' });
  }

  const row = getDb()
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(req.session.userId);
  if (!row) return res.status(401).json({ error: 'Sesión inválida' });

  if (!bcrypt.compareSync(String(currentPassword), row.password_hash)) {
    return res.status(401).json({ error: 'Contraseña actual incorrecta' });
  }

  const hash = bcrypt.hashSync(String(newPassword), 10);
  getDb()
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(hash, row.id);
  res.json({ ok: true });
});

router.post('/:id/reset-password', requireSuperadmin, (req, res) => {
  const id = Number(req.params.id);
  const { password } = req.body || {};
  if (!password || String(password).length < 4) {
    return res.status(400).json({ error: 'Password nueva requerida' });
  }
  const user = getDb().prepare('SELECT id FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });

  const hash = bcrypt.hashSync(String(password), 10);
  getDb()
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(hash, id);
  res.json({ ok: true });
});

export default router;
