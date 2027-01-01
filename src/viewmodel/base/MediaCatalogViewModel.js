import { BaseViewModel } from './BaseViewModel.js';
import { loadCategoryPagination } from './pagination.js';
import { isExcludedMedia } from '../../utils/media/mediaLabels.js';

/**
 * MediaCatalogViewModel
 * Specialized ViewModel base class for paginated media catalog feeds, category lists, and detail routes.
 * Keeps catalog-specific orchestration separate from core observable state in BaseViewModel.
 */
export class MediaCatalogViewModel extends BaseViewModel {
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
  loadPagination = (options) => loadCategoryPagination(this, options);

  /**
   * Load a full media feed (trending, upcoming, categories) under a single guarded operation.
   * @protected
   * @param {string} operationKey
   * @param {Array<Promise<any>>} tasks
   * @returns {Promise<Array<any>|null>}
   */
  _loadMediaFeed(operationKey, tasks) {
    return this.runAsync(
      operationKey,
      () => Promise.all(tasks),
      () => ({ feedLoaded: true })
    );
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
