import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { initDb, getDb } from './db.js';
import { BUNDLED_COVERS_DIR } from './covers.js';
import { slugify } from './slugify.js';

const API = 'https://api.thegamesdb.net/v1';
const SWITCH_PLATFORM_ID = 4971;
const EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const apiKey = process.env.TGDB_API_KEY;
if (!apiKey) {
  console.error('Falta TGDB_API_KEY en .env');
  console.error('Consíguela gratis en https://thegamesdb.net/ (API)');
  process.exit(1);
}

await initDb();
fs.mkdirSync(BUNDLED_COVERS_DIR, { recursive: true });

const rows = getDb()
  .prepare(
    `SELECT DISTINCT title, platform
     FROM games
     ORDER BY title COLLATE NOCASE`
  )
  .all();

const pending = [];
const seenSlugs = new Set();
let skip = 0;

for (const row of rows) {
  const slug = slugify(row.title);
  if (!slug || seenSlugs.has(slug)) continue;
  seenSlugs.add(slug);
  if (hasCover(slug)) {
    skip++;
    continue;
  }
  pending.push({
    title: row.title,
    platform: row.platform,
    slug,
  });
}

console.log(
  `DB: ${seenSlugs.size} títulos únicos → ${pending.length} sin cover (${skip} ya tienen).`
);

if (pending.length === 0) {
  console.log('Nada que descargar.');
  process.exit(0);
}

let ok = 0;
let fail = 0;

for (const game of pending) {
  try {
    const url = await findBoxartUrl(game);
    if (!url) {
      console.warn(`miss  ${game.slug}  (${game.title})`);
      fail++;
      await sleep(400);
      continue;
    }
    const dest = path.join(BUNDLED_COVERS_DIR, `${game.slug}.jpg`);
    await download(url, dest);
    console.log(`ok    ${game.slug}`);
    ok++;
  } catch (err) {
    console.warn(`fail  ${game.slug}: ${err.message}`);
    fail++;
  }
  await sleep(450);
}

console.log(`\nListo: ${ok} bajadas, ${skip} ya existían, ${fail} sin cover.`);
if (fail) {
  console.log(
    'Las que fallaron: placeholder hasta que las añadas a mano en public/covers/.'
  );
}

function hasCover(slug) {
  return EXTS.some((ext) =>
    fs.existsSync(path.join(BUNDLED_COVERS_DIR, `${slug}${ext}`))
  );
}

async function findBoxartUrl(game) {
  const platformId =
    game.platform === 'switch1' ? SWITCH_PLATFORM_ID : undefined;
  let hit = await searchBoxart(game.title, platformId);
  if (!hit && platformId) {
    hit = await searchBoxart(game.title, undefined);
  }
  return hit;
}

async function searchBoxart(name, platformId) {
  const params = new URLSearchParams({
    apikey: apiKey,
    name,
    include: 'boxart',
  });
  if (platformId) params.set('filter[platform]', String(platformId));

  const res = await fetch(`${API}/Games/ByGameName?${params}`, {
    headers: { 'User-Agent': 'game-radar-cover-fetch/1.0' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`TGDB search HTTP ${res.status}`);
  const json = await res.json();
  const list = json?.data?.games;
  if (!Array.isArray(list) || list.length === 0) return null;

  const best = pickBest(list, name);
  const gameId = String(best.id);
  const boxart = json?.include?.boxart;
  if (!boxart) return null;

  const base =
    boxart.base_url?.medium ||
    boxart.base_url?.original ||
    boxart.base_url?.large ||
    'https://cdn.thegamesdb.net/images/original/';
  const images = boxart.data?.[gameId];
  if (!Array.isArray(images)) return null;

  const front =
    images.find((i) => i.type === 'boxart' && i.side === 'front') ||
    images.find((i) => i.type === 'boxart') ||
    images.find((i) => i.type === 'clearlogo');
  if (!front?.filename) return null;
  return base.replace(/\/?$/, '/') + front.filename.replace(/^\//, '');
}

function pickBest(list, title) {
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const target = norm(title);
  const exact = list.find((g) => norm(g.game_title) === target);
  if (exact) return exact;
  const starts = list.find((g) => norm(g.game_title).startsWith(target));
  if (starts) return starts;
  return list[0];
}

async function download(url, dest) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'game-radar-cover-fetch/1.0' },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`download HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length < 500) throw new Error('archivo demasiado pequeño');
  if (buf.length > 8 * 1024 * 1024) throw new Error('archivo demasiado grande');
  fs.writeFileSync(dest, buf);
}
