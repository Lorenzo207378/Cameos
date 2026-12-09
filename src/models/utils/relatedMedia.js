import { isExcludedMedia } from './mediaLabels.js';

/**
 * Conta quanti generi del candidato coincidono con quelli del media corrente.
 * @param {Record<string, any>} item
 * @param {Set<number>} targetGenres
 * @returns {number}
 */
function countSharedGenres(item, targetGenres) {
  const ids = item.genreIds || item.genre_ids;
  if (targetGenres.size === 0 || !Array.isArray(ids)) return 0;
  let shared = 0;
  for (const id of ids) {
    if (targetGenres.has(id)) shared += 1;
  }
  return shared;
}

/**
 * Estrae o reidrata la singola pagina di media correlati (`recommendations` + `similar`),
 * dando priorita' ai titoli con generi condivisi ed escludendo duplicati, self e media esclusi.
 * @template T
 * @param {Record<string, any>|null|undefined} data
 * @param {{ currentId: number|string|null, genreIds: Array<number>, createModel: (item: Record<string, any>) => T }} options
 * @returns {Array<T>}
 */
export function extractRelatedMedia(data, { currentId, genreIds, createModel }) {
  if (!data || typeof data !== 'object') return [];
  if (Array.isArray(data.relatedMedia)) return data.relatedMedia.map(createModel);
  if (!data.recommendations && !data.similar) return [];

  const currentKey = currentId !== null && currentId !== undefined ? String(currentId) : null;
  const targetGenres = new Set(Array.isArray(genreIds) ? genreIds : []);
  const seenIds = new Set();

  /** @param {Array<Record<string, any>>|undefined} list @param {boolean} isSimilar */
  const collect = (list, isSimilar) => {
    const entries = [];
    for (const item of list || []) {
      if (!item || item.id === null || item.id === undefined) continue;
      const key = String(item.id);
      if (key === currentKey || seenIds.has(key) || isExcludedMedia(item)) continue;
      seenIds.add(key);
      entries.push({ item, isSimilar, shared: countSharedGenres(item, targetGenres) });
    }
    return entries;
  };

  const recs = collect(data.recommendations?.results, false);
  const sims = collect(data.similar?.results, true);
  const matchingSims = targetGenres.size > 0 ? sims.filter((entry) => entry.shared > 0) : sims;
  const selected = (recs.length > 0 || matchingSims.length > 0) ? [...recs, ...matchingSims] : sims;

  // Array.prototype.sort e' stabile: a parita' di priorita' mantiene l'ordine originale di TMDB.
  selected.sort((a, b) => {
    if ((b.shared > 0) !== (a.shared > 0)) return b.shared > 0 ? 1 : -1;
    if (a.isSimilar !== b.isSimilar) return a.isSimilar ? 1 : -1;
    return b.shared - a.shared;
  });

  return selected.map((entry) => createModel(entry.item));
}
