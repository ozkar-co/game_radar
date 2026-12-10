/**
 * Labels de posesión: primera = "mucho tiempo"; luego relativo.
 * @param {string | null | undefined} assignedAt ISO/SQLite datetime
 * @param {boolean} isFirstPossession
 */
export function heldForLabel(assignedAt, isFirstPossession) {
  if (isFirstPossession) return 'mucho tiempo';
  if (!assignedAt) return 'mucho tiempo';

  const then = parseSqliteDatetime(assignedAt);
  if (!then) return 'mucho tiempo';

  const ms = Date.now() - then.getTime();
  const days = Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));

  if (days < 30) {
    const n = Math.max(1, days || 1);
    return n === 1 ? '1 día' : `${n} días`;
  }

  const months = Math.floor(days / 30);
  if (months < 12) {
    return months === 1 ? '1 mes' : `${months} meses`;
  }

  const years = Math.floor(months / 12);
  return years === 1 ? '1 año' : `${years} años`;
}

function parseSqliteDatetime(value) {
  // SQLite datetime('now') → "YYYY-MM-DD HH:MM:SS" (UTC-ish)
  const normalized = String(value).includes('T')
    ? String(value)
    : String(value).replace(' ', 'T') + 'Z';
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}
