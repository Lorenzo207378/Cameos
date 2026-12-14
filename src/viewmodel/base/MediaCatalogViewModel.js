import { BaseViewModel, isValidNumericParam } from './BaseViewModel.js';
import { loadCategoryPagination } from './pagination.js';
import { isExcludedMedia } from '../../utils/media/mediaLabels.js';

export { isValidNumericParam };

/**
 * MediaCatalogViewModel
 * Specialized ViewModel base class for paginated media catalog feeds, category lists, and detail routes.
 * Keeps catalog-specific orchestration separate from core observable state in BaseViewModel.
 */
export class MediaCatalogViewModel extends BaseViewModel {
  /**
   * @param {Object} [initialState={}]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(initialState = {}, options = {}) {
    super(initialState, options);
    this.loadPagination = this.loadPagination.bind(this);
    this.mapPaginatedResult = this.mapPaginatedResult.bind(this);
  }

  /**
   * Map a paginated repository response (`results`, `page`, `total_pages`, `total_results`) to catalog state fields.
   * @protected
   * @param {string} listKey
   * @param {Object} [response={}]
   * @returns {Object}
   */
  mapPaginatedResult(listKey, response = {}) {
    return {
      [listKey]: response.results || [],
      page: response.page || 1,
      totalPages: response.total_pages || 0,
      totalResults: response.total_results || 0
    };
  }

  /** Load multiple catalog categories in parallel, isolating per-category errors. */
  async _loadCategoryList(categories, loaderFn, label = 'MediaCatalogViewModel') {
    const results = await Promise.all(
      (categories || []).map(async (catKey) => {
        try {
          const items = await loaderFn(catKey);
          return [catKey, items || []];
        } catch (err) {
          console.warn(`[${label}] Failed to load category ${catKey}:`, err);
          return [catKey, []];
        }
      })
    );
    return Object.fromEntries(results);
  }

  /** Load a full media feed (trending, upcoming, categories) under a single guarded operation. */
  async _loadMediaFeed(operationKey, tasks) {
    return this.runAsync(
      operationKey,
      async () => {
        await Promise.all(tasks);
        return this.state;
      },
      () => ({ feedLoaded: true })
    );
  }

  /**
   * Common pagination handler for category lists (single page load or incremental append).
   * @param {Object} options
   * @param {string} options.categoryKey - Key identifier (e.g. 'upcoming', 'action')
   * @param {string} options.listMapProp - State map property holding category arrays (e.g. 'categoryMovies', 'categorySeries')
   * @param {string} [options.asyncKey] - Sequence counter key for stale-response protection
   * @param {(page: number) => Promise<{ results?: Array<any>, total_pages?: number }>} options.fetchPage
   * @param {import('./pagination.js').PaginationParams} [options.params={}]
   * @returns {Promise<Array<any>>}
   */
  loadPagination(options) {
    return loadCategoryPagination(this, options);
  }

  /**
   * Deriva in memoria i media correlati da `recommendations` e `similar` gia' presenti sul dettaglio,
   * preservando l'ordine TMDB e rimuovendo duplicati, self e contenuti esclusi.
   * @protected
   * @template T
   * @param {{ id?: number|string|null, recommendations?: Array<Object>, similar?: Array<Object> }|null|undefined} media
   * @param {function(new:T, Object)} ModelClass
   * @returns {Array<T>}
   */
  _extractRelatedMedia(media, ModelClass) {
    if (!media) return [];
    const seenIds = new Set(media.id !== null && media.id !== undefined ? [String(media.id)] : []);
    const results = [];
    for (const item of [...(media.recommendations || []), ...(media.similar || [])]) {
      if (!item || item.id === null || item.id === undefined) continue;
      const key = String(item.id);
      if (seenIds.has(key) || isExcludedMedia(item)) continue;
      seenIds.add(key);
      results.push(item instanceof ModelClass ? item : new ModelClass(item));
    }
    return results;
  }
}
