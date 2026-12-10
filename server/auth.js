import bcrypt from 'bcryptjs';
import { getDb, publicUser } from './db.js';

export function requireAuth(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'No autenticado' });
  }
  next();
}

export function requireSuperadmin(req, res, next) {
  if (!req.session?.userId) {
    return res.status(401).json({ error: 'No autenticado' });
  }
  if (!req.session.isSuperadmin) {
    return res.status(403).json({ error: 'Solo Super Admin' });
  }
  next();
}

export function findUserById(id) {
  return getDb().prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function findUserByUsername(username) {
  return getDb()
    .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
    .get(username);
}

export function verifyLogin(username, password) {
  const user = findUserByUsername(username);
  if (!user) return null;
  if (!bcrypt.compareSync(password, user.password_hash)) return null;
  return publicUser(user);
}

export function setSessionUser(req, user) {
  req.session.userId = user.id;
  req.session.isSuperadmin = user.isSuperadmin;
}

export function clearSession(req) {
  return new Promise((resolve, reject) => {
    req.session.destroy((err) => (err ? reject(err) : resolve()));
  });
}
