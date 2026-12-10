import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './db.js';
import { slugify } from './slugify.js';

export const BUNDLED_COVERS_DIR = path.join(ROOT, 'public', 'covers');

const EXTS = ['.jpg', '.jpeg', '.png', '.webp'];

/** @returns {string | null} public URL like /covers/slug.jpg */
export function coverUrlForTitle(title) {
  const slug = slugify(title);
  if (!slug) return null;

  for (const ext of EXTS) {
    const file = path.join(BUNDLED_COVERS_DIR, `${slug}${ext}`);
    if (fs.existsSync(file)) {
      return `/covers/${slug}${ext}`;
    }
  }
  return null;
}
