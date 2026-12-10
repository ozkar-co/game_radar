import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import session from 'express-session';
import { initDb, ROOT } from './db.js';
import { BUNDLED_COVERS_DIR } from './covers.js';
import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import gamesRoutes from './routes/games.js';

const PORT = Number(process.env.PORT) || 3011;

await initDb();

const app = express();
app.use(express.json({ limit: '1mb' }));

app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-only-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  })
);

app.use('/api', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/games', gamesRoutes);

const publicPath = path.join(ROOT, 'public');

// Assets vivos desde public/ (titles.json, covers) — sin rebuild
app.use(
  '/covers',
  express.static(BUNDLED_COVERS_DIR, {
    maxAge: '7d',
    setHeaders(res, filePath) {
      if (filePath.endsWith('.json')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);
app.use(
  express.static(publicPath, {
    setHeaders(res, filePath) {
      if (filePath.endsWith('.json')) {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  })
);

const distPath = path.join(ROOT, 'dist');
app.use(express.static(distPath));

app.get('/api/*', (_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.get('*', (_req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Game Radar escuchando en http://localhost:${PORT}`);
});
