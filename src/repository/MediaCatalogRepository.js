import { BaseRepository } from './BaseRepository.js';
import { STORES } from '../storage/IndexedDBService.js';
import { normalizeSearchText } from '../utils/media/search.js';
import { isExcludedMedia } from '../utils/media/mediaLabels.js';

/**
 * MediaCatalogRepository
 * Specialized Repository base class for media catalog queries and online/offline title search.
 */
export class MediaCatalogRepository extends BaseRepository {
  /**
   * @param {any} backend
   * @param {import('../storage/IndexedDBService.js').IndexedDBService} [storage]
   * @param {'movie'|'tv'} [mediaType='movie']
   */
  constructor(backend, storage = undefined, mediaType = 'movie') {
    super(storage);
    /** @type {any} */
    this.backend = backend;
    this.mediaType = mediaType;
  }

  /**
   * Centralize catalog pagination queries (discover, upcoming, category, trending).
   * @protected
   * @template T
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} options
   * @param {string} options.prefix
   * @param {Object} [options.queryParams={}]
   * @param {string} [options.language]
   * @param {boolean} [options.cache=true]
   * @param {boolean} [options.force=false]
   * @param {Function} options.fetchRemote
   * @param {Function} [options.saveItems]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executeMediaCatalogPage(ModelClass, {
    prefix,
    queryParams = {},
    language = undefined,
    cache = true,
    force = false,
    fetchRemote,
    saveItems = undefined
  }) {
    const lang = this.normalizeLanguage(language);
    const queryKey = this.buildCacheKey(prefix, { ...queryParams, language: lang });
    return this._executePaginatedQuery(queryKey, () => fetchRemote(lang), ModelClass, {
      cache,
      force,
      onSaveItems: saveItems ? (results) => saveItems(results, lang) : undefined
    });
  }

  /**
   * Route media title search between TMDB (online, warming local item store) and local IndexedDB items (offline).
   * @protected
   * @template {{ popularity?: number }} T
   * @param {{ query?: string, page?: number, language?: string }|undefined} params
   * @param {function(new:T, Object)} ModelClass
   * @param {{ mediaType: 'movie'|'tv', saveItems: Function, fetchRemote: Function }} options
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executeMediaSearch(params, ModelClass, { mediaType, saveItems, fetchRemote }) {
    const query = String(params?.query ?? '').trim();
    if (!query) return { page: 1, total_pages: 0, total_results: 0, results: [] };

    const page = Math.max(1, Number(params?.page) || 1);
    const lang = this.normalizeLanguage(params?.language);
    const storeName = mediaType === 'movie' ? STORES.MOVIES : STORES.SERIES;
    const context = this.buildCacheKey(`search_${mediaType}`, { query: query.toLowerCase(), page, language: lang });

    return this._dedupeRequest(`search:${context}`, () => this.executeWithFallback({
      context,
      fetchRemote: async () => {
        const res = await fetchRemote({ query, page, language: lang });
        return { ...res, results: (res.results || []).filter((item) => !isExcludedMedia(item)) };
      },
      saveLocal: (fresh) => saveItems(fresh.results || [], lang),
      getLocal: async () => {
        const local = await this._searchLocalMedia(storeName, { query, language: lang }, ModelClass);
        return !this.isOnline() || local.results.length > 0 ? local : null;
      }
    }));
  }

  /**
   * Search locally cached movies or series by title strictly within the active language.
   * @protected
   * @template {{ popularity?: number }} T
   * @param {string} storeName
   * @param {{ query?: string, language: string }} criteria
   * @param {function(new:T, Object)} ModelClass
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _searchLocalMedia(storeName, { query = '', language }, ModelClass) {
    const fields = storeName === STORES.MOVIES ? ['title', 'originalTitle'] : ['name', 'originalName'];
    const needle = normalizeSearchText(query);
    const byId = new Map();

    for (const record of await this.storage.getAll(storeName)) {
      const entity = record?.language === language ? record.data : null;
      if (!entity || isExcludedMedia(entity)) continue;
      const matches = Boolean(needle) && fields.some((f) => normalizeSearchText(entity[f]).includes(needle));
      if (matches && (!byId.has(entity.id) || record.isComplete)) byId.set(entity.id, record);
    }

    const results = [...byId.values()]
      .map((record) => new ModelClass(record.data))
      .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return { page: 1, total_pages: 1, total_results: results.length, results };
  }
}
