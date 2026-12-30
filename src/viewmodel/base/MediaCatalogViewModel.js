import { BaseViewModel } from './BaseViewModel.js';
import { loadCategoryPagination } from './pagination.js';
import { isSameMediaTarget, normalizeMediaReference } from '../../utils/media/mediaReference.js';
import { normalizeLanguage } from '../../utils/language/languages.js';
import { isExcludedMedia } from '../../utils/media/mediaLabels.js';
import { isNetworkOnline } from '../../utils/network/networkStatus.js';

const MEDIA_REFS_PAGE_SIZE = 20;

/**
 * MediaCatalogViewModel
 * Specialized ViewModel base class for paginated media catalog feeds, category lists, and detail routes.
 * Keeps catalog-specific orchestration separate from core observable state in BaseViewModel.
 */
export class MediaCatalogViewModel extends BaseViewModel {
  _loadedRefKeys = new Map();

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

  /**
   * Risolve un singolo riferimento media isolando eventuali errori di rete o disallineamenti.
   * @param {Object} target
   * @param {(target: Object, language: string, force: boolean) => Promise<Object|null>} loadItem
   * @param {string} language
   * @param {boolean} force
   * @returns {Promise<Object>}
   */
  async _resolveMediaRef(target, loadItem, language, force) {
    /** @param {string} message */
    const toFallback = (message) => {
      console.warn(`[${this.constructor.name}] Risoluzione media fallita per ${target.targetKey}:`, message);
      return {
        ...target,
        ...(target.mediaType !== 'movie' ? { seriesId: target.mediaId } : {}),
        resolutionError: message
      };
    };

    try {
      const media = await loadItem(target, language, force);
      if (!media || !isSameMediaTarget(media, target)) {
        return toFallback(`Dati multimediali non validi per ${target.targetKey}`);
      }
      return media;
    } catch (error) {
      return toFallback(error instanceof Error ? error.message : String(error));
    }
  }

  /**
   * Pagina una lista di riferimenti media tramite `loadPagination` (20 elementi per pagina),
   * ricomponendo pagina 1 quando cambiano le chiavi senza invalidare la cache TTL dei Repository.
   * @protected
   * @param {Object} options
   * @param {string} options.categoryKey
   * @param {string} options.listMapProp
   * @param {Array<*>} options.refs
   * @param {(target: Object, language: string, force: boolean) => Promise<Object|null>} options.loadItem
   * @param {import('./pagination.js').PaginationParams} [options.params={}]
   * @returns {Promise<Array<any>>}
   */
  _loadMediaRefsPage({ categoryKey, listMapProp, refs = [], loadItem, params = {} }) {
    const targets = [];
    for (const ref of refs) {
      try {
        targets.push(normalizeMediaReference(ref));
      } catch (error) {
        console.error(`[${this.constructor.name}] Riferimento media non valido:`, error);
      }
    }

    const keysSignature = targets.map((target) => target.targetKey).join('|');
    const existingItems = this.state[listMapProp]?.[categoryKey] || [];
    const hasFailedItems = existingItems.some((item) => Boolean(item?.resolutionError));
    const shouldRefresh = !params.append && (
      this._loadedRefKeys.get(categoryKey) !== keysSignature
      || (hasFailedItems && isNetworkOnline())
    );
    if (!params.append) {
      this._loadedRefKeys.set(categoryKey, keysSignature);
    }
    const language = normalizeLanguage(params.language || this.language);
    const forceRemote = Boolean(params.force);

    return this.loadPagination({
      categoryKey,
      listMapProp,
      fetchPage: async (page) => {
        const start = (page - 1) * MEDIA_REFS_PAGE_SIZE;
        const slice = targets.slice(start, start + MEDIA_REFS_PAGE_SIZE);
        const results = await Promise.all(
          slice.map((target) => this._resolveMediaRef(target, loadItem, language, forceRemote))
        );
        return {
          results,
          total_pages: Math.max(1, Math.ceil(targets.length / MEDIA_REFS_PAGE_SIZE))
        };
      },
      params: { ...params, language, force: forceRemote || shouldRefresh }
    });
  }
}
