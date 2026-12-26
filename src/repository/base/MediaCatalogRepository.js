import { BaseRepository } from './BaseRepository.js';
import { MediaStats } from '../../models/MediaStats.js';
import { Review } from '../../models/Review.js';
import { STORES } from '../../storage/IndexedDBService.js';
import { normalizeSearchText } from '../../utils/media/search.js';
import { isExcludedMedia } from '../../utils/media/mediaLabels.js';

/**
 * MediaCatalogRepository
 * Specialized Repository base class for media catalog queries and online/offline title search.
 */
export class MediaCatalogRepository extends BaseRepository {
  /**
   * @param {any} backend
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   * @param {'movie'|'tv'} [mediaType='movie']
   */
  constructor(backend, storage = undefined, mediaType = 'movie') {
    super(storage);
    /** @type {any} */
    this.backend = backend;
    this.mediaType = mediaType;
  }

  /**
   * Salva statistiche e recensioni condivise tra lingue negli store dedicati.
   * @param {string} targetKey
   * @param {import('../../models/MediaStats.js').MediaStats|null|undefined} stats
   * @param {Array<import('../../models/Review.js').Review>|null|undefined} reviews
   * @returns {Promise<void>}
   */
  async _saveCommunityCache(targetKey, stats, reviews) {
    if (stats?.targetKey) {
      await this.storage.put(STORES.MEDIA_STATS, {
        cacheKey: `stats:${targetKey}`,
        targetKey,
        data: { ...stats }
      });
    }
    if (Array.isArray(reviews)) {
      const previous = await this.storage.getByIndex(STORES.REVIEWS, 'targetKey', targetKey);
      await Promise.all(previous.map((record) => this.storage.delete(STORES.REVIEWS, record.cacheKey)));
      if (reviews.length > 0) {
        await this.storage.putMany(STORES.REVIEWS, reviews.map((review) => ({
          cacheKey: `review:${review.id}`,
          uid: review.uid,
          targetKey: review.targetKey,
          data: { ...review }
        })));
      }
    }
  }

  /**
   * Legge statistiche e recensioni locali per ricomporre il dettaglio completo.
   * @param {string} targetKey
   * @returns {Promise<{ stats: MediaStats|null, reviews: Array<Review> }>}
   */
  async _loadCommunityCache(targetKey) {
    const [statsRecord, reviewRecords] = await Promise.all([
      this.storage.get(STORES.MEDIA_STATS, `stats:${targetKey}`),
      this.storage.getByIndex(STORES.REVIEWS, 'targetKey', targetKey)
    ]);
    return {
      stats: statsRecord?.data ? new MediaStats(statsRecord.data) : null,
      reviews: reviewRecords
        .map((item) => new Review(item.data))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    };
  }

  /**
   * Delega lo store media a `_executeEntityDetails`, separando e ricomponendo i dati community
   * negli store condivisi solo per i dettagli completi.
   * @protected
   * @template T
   * @param {function(new:T, Object)} ModelClass
   * @param {Parameters<BaseRepository['_executeEntityDetails']>[1] & { targetKey: string }} options
   * @returns {Promise<T>}
   */
  _executeMediaDetails(ModelClass, options) {
    if (!options.isComplete) return this._executeEntityDetails(ModelClass, options);

    const { targetKey, onSave, ...entityOptions } = options;
    return this._executeEntityDetails(ModelClass, {
      ...entityOptions,
      serialize: (entity) => {
        const data = { ...entity };
        delete data.stats;
        delete data.reviews;
        return data;
      },
      onSave: async (freshEntity, lang) => {
        await this._saveCommunityCache(targetKey, freshEntity.stats, freshEntity.reviews);
        if (onSave) await onSave(freshEntity, lang);
      },
      onLoad: () => this._loadCommunityCache(targetKey)
    });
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
   * @param {boolean} [options.force=false]
   * @param {Function} options.fetchRemote
   * @param {Function} [options.saveItems]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  _executeMediaCatalogPage(ModelClass, {
    prefix,
    queryParams = {},
    language = undefined,
    force = false,
    fetchRemote,
    saveItems = undefined
  }) {
    const lang = this.normalizeLanguage(language);
    const queryKey = this.buildCacheKey(prefix, { ...queryParams, language: lang });
    return this._executePaginatedQuery(queryKey, () => fetchRemote(lang), ModelClass, {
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
   * @param {{ saveItems: Function, fetchRemote: Function }} options
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executeMediaSearch(params, ModelClass, { saveItems, fetchRemote }) {
    const query = String(params?.query ?? '').trim();
    if (!query) return { page: 1, total_pages: 0, total_results: 0, results: [] };

    const page = Math.max(1, Number(params?.page) || 1);
    const lang = this.normalizeLanguage(params?.language);
    const storeName = this.mediaType === 'movie' ? STORES.MOVIES : STORES.SERIES;
    const context = this.buildCacheKey(`search_${this.mediaType}`, { query: query.toLowerCase(), page, language: lang });

    return this._dedupeRequest(`search:${context}`, () => this.executeWithFallback({
      context,
      fetchRemote: () => fetchRemote({ query, page, language: lang }),
      saveLocal: (fresh) => saveItems(fresh.results || [], lang),
      getLocal: async () => {
        if (page > 1) return null;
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
    const results = [];

    for (const record of await this.storage.getByIndex(storeName, 'language', language)) {
      const entity = record?.data;
      if (!entity || isExcludedMedia(entity)) continue;
      const matches = Boolean(needle) && fields.some((f) => normalizeSearchText(entity[f]).includes(needle));
      if (matches) results.push(new ModelClass(entity));
    }

    results.sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
    return { page: 1, total_pages: 1, total_results: results.length, results };
  }
}
