import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { getDb, initDb, withTransaction } from './db.js';

/**
 * Datos de prueba manuales. No corre en run.sh.
 * Uso: npm run seed:demo
 */
initDb();
const db = getDb();

const passwordHash = bcrypt.hashSync('demo1234', 10);

const ensureUser = db.prepare(`
  INSERT INTO users (username, password_hash, display_name, is_superadmin)
  VALUES (@username, @password_hash, @display_name, @is_superadmin)
  ON CONFLICT(username) DO UPDATE SET display_name = excluded.display_name
`);

const demoUsers = [
  { username: 'ana', display_name: 'Ana', is_superadmin: 0 },
  { username: 'bruno', display_name: 'Bruno', is_superadmin: 0 },
  { username: 'carla', display_name: 'Carla', is_superadmin: 0 },
];

for (const u of demoUsers) {
  ensureUser.run({
    username: u.username,
    password_hash: passwordHash,
    display_name: u.display_name,
    is_superadmin: u.is_superadmin,
  });
}

const users = db
  .prepare('SELECT id, username FROM users WHERE username IN (?, ?, ?, ?)')
  .all('ana', 'bruno', 'carla', process.env.ADMIN_USERNAME || 'admin');

const byName = Object.fromEntries(users.map((u) => [u.username, u.id]));
const adminId =
  byName[process.env.ADMIN_USERNAME || 'admin'] ||
  db.prepare('SELECT id FROM users WHERE is_superadmin = 1 LIMIT 1').get()?.id;

if (!adminId) {
  console.error('No hay admin; arranca la app una vez con .env primero.');
  process.exit(1);
}

const existingGames = db.prepare('SELECT COUNT(*) AS n FROM games').get().n;
if (existingGames > 0) {
  console.log(`Ya hay ${existingGames} juegos; seed demo no duplica catálogo.`);
  console.log('Users demo (password demo1234): ana, bruno, carla');
  process.exit(0);
}

const insertGame = db.prepare(`
  INSERT INTO games (title, platform, owner_user_id, assigned_at, created_by)
  VALUES (?, ?, ?, ?, ?)
`);
const insertHistory = db.prepare(`
  INSERT INTO ownership_history (game_id, owner_user_id, assigned_by, assigned_at)
  VALUES (?, ?, ?, ?)
`);

const demos = [
  {
    title: 'The Legend of Zelda: Tears of the Kingdom',
    platform: 'switch1',
    owner: 'ana',
  },
  {
    title: 'Mario Kart 8 Deluxe',
    platform: 'switch1',
    owner: 'bruno',
  },
  {
    title: 'Super Mario Odyssey',
    platform: 'switch1',
    owner: null,
  },
  {
    title: 'Animal Crossing: New Horizons',
    platform: 'switch1',
    owner: 'carla',
  },
  {
    title: 'Metroid Prime Remastered',
    platform: 'switch1',
    owner: null,
  },
  {
    title: 'Donkey Kong Bananza',
    platform: 'switch2',
    owner: 'ana',
    assignedAt: daysAgo(12),
    priorOwner: 'bruno',
  },
];

withTransaction(() => {
  for (const g of demos) {
    const ownerId = g.owner ? byName[g.owner] : null;
    const assignedAt = ownerId ? g.assignedAt || daysAgo(400) : null;
    const result = insertGame.run(
      g.title,
      g.platform,
      ownerId,
      assignedAt,
      adminId
    );
    const gameId = Number(result.lastInsertRowid);

    if (g.priorOwner && ownerId) {
      const priorId = byName[g.priorOwner];
      insertHistory.run(gameId, priorId, adminId, daysAgo(200));
      insertHistory.run(gameId, ownerId, adminId, assignedAt);
    } else if (ownerId) {
      insertHistory.run(gameId, ownerId, adminId, assignedAt);
    }
  }
});

console.log('Seed demo listo.');
console.log('- Users: ana / bruno / carla  password: demo1234');
console.log('- Admin: el de tu .env');
console.log('- Juegos de ejemplo con y sin dueño; Bananza tiene reasignación.');

function daysAgo(n) {
  const d = new Date(Date.now() - n * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 19).replace('T', ' ');
}
