import { Router } from 'express';
import {
  clearSession,
  findUserById,
  requireAuth,
  setSessionUser,
  verifyLogin,
} from '../auth.js';
import { publicUser } from '../db.js';

const router = Router();

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'Usuario y contraseña requeridos' });
  }
  const user = verifyLogin(String(username).trim(), String(password));
  if (!user) {
    return res.status(401).json({ error: 'Credenciales inválidas' });
  }
  setSessionUser(req, user);
  res.json({ user });
});

router.post('/logout', requireAuth, async (req, res) => {
  await clearSession(req);
  res.clearCookie('connect.sid');
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  const row = findUserById(req.session.userId);
  if (!row) {
    return res.status(401).json({ error: 'Sesión inválida' });
  }
  res.json({ user: publicUser(row) });
});

export default router;
