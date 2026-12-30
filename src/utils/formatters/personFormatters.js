export const UNCREDITED_REGEX = /\b(uncredited|non accreditato)\b/i;
const UNCREDITED_CLEAN_REGEX = /\s*\(\s*(uncredited|non accreditato)\s*\)|\b(uncredited|non accreditato)\b/gi;

/**
 * Strips uncredited notations from a character or role string.
 * @param {string} [role='']
 * @returns {string}
 */
export function stripUncredited(role = '') {
  return String(role || '').replace(UNCREDITED_CLEAN_REGEX, '').replace(/[\s\-/]+$/, '').trim();
}

/** @param {Record<string, any>|null|undefined} person */
function normalizeActorName(person) {
  return (person?.name || person?.original_name || '').trim().toLowerCase();
}

/**
 * Deduplicate crew members by ID or name while preserving list order.
 * @param {Array<Object>} [list=[]]
 * @returns {Array<Object>}
 */
export function dedupeCrew(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  return list.filter((member) => {
    const key = member?.id ? String(member.id) : normalizeActorName(member);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Merge "/" separated character captions with case-insensitive deduplication.
 * @param {...(string|null|undefined)} values
 * @returns {string}
 */
export function mergeCharacterRoles(...values) {
  /** @type {Map<string, string>} */
  const unique = new Map();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    for (const part of value.split('/')) {
      const text = part.trim();
      const key = text.toLowerCase();
      if (text && !unique.has(key)) unique.set(key, text);
    }
  }
  return [...unique.values()].join(' / ');
}

/**
 * Merge two cast/acting credit entries for the same actor or media into a single record.
 * @param {Record<string, any>} existing
 * @param {Record<string, any>} next
 * @returns {Record<string, any>}
 */
export function mergeCastEntry(existing, next) {
  const orders = [existing.order, next.order].filter((n) => typeof n === 'number' && Number.isFinite(n));
  return {
    ...existing,
    character: mergeCharacterRoles(existing.character, next.character),
    popularity: Math.max(Number(existing.popularity) || 0, Number(next.popularity) || 0),
    ...(orders.length ? { order: Math.min(...orders) } : {}),
    ...(existing.episode_count !== undefined || next.episode_count !== undefined
      ? { episode_count: Math.max(Number(existing.episode_count) || 0, Number(next.episode_count) || 0) }
      : {}),
    ...(existing.total_episode_count !== undefined || next.total_episode_count !== undefined
      ? { total_episode_count: Math.max(Number(existing.total_episode_count) || 0, Number(next.total_episode_count) || 0) }
      : {}),
    ...(Array.isArray(existing.roles) || Array.isArray(next.roles)
      ? { roles: [...(existing.roles || []), ...(next.roles || [])] }
      : {})
  };
}

/**
 * Deduplicate cast/acting credits by ID (fallback normalized name), preserving order
 * and merging repeated TMDB credits into one entry.
 * @param {Array<Record<string, any>>} [list=[]]
 * @returns {Array<Record<string, any>>}
 */
export function dedupeCast(list) {
  if (!Array.isArray(list)) return [];

  /** @type {Map<string, Record<string, any>>} */
  const byKey = new Map();
  list.forEach((member, idx) => {
    if (!member || typeof member !== 'object') return;
    const key = member.id !== undefined && member.id !== null
      ? `id:${String(member.id)}`
      : (normalizeActorName(member) || `idx:${idx}`);
    const existing = byKey.get(key);
    byKey.set(key, existing ? mergeCastEntry(existing, member) : member);
  });

  return [...byKey.values()];
}

/** Identify creative roles in regular person credits and aggregated TV crew credits. */
export function getCrewRoleKeys(credit) {
  const jobs = [credit.job, ...(credit.jobs || []).map((item) => item.job)];
  const roles = [];
  if (jobs.includes('Director')) roles.push('detail.directing');
  if (credit.department === 'Writing' || jobs.some((job) => ['Screenplay', 'Writer', 'Teleplay', 'Story', 'Novel', 'Characters'].includes(job))) {
    roles.push('detail.writing');
  }
  if (jobs.includes('Creator')) roles.push('detail.creation');
  return roles;
}

/** Preserve person IDs and names when extracting directors/writers from aggregated TV credits. */
export function selectCrewByRole(crew, roleKey) {
  return dedupeCrew(crew.filter((credit) => getCrewRoleKeys(credit).includes(roleKey)));
}
