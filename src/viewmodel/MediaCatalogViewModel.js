import { BaseViewModel } from './BaseViewModel.js';
import { buildPaginationPatch, combinePages, mergeCategoryPatch, planPaginationLoad } from './pagination.js';

/**
 * Validate that a numeric route/entity identifier is a finite integer (> 0 by default, or >= 0 with allowZero).
 * @param {number|string|null|undefined} value
 * @param {{ allowZero?: boolean }} [options={}]
 * @returns {boolean}
 */
export function isValidNumericParam(value, { allowZero = false } = {}) {
  if (value === null || value === undefined || value === '') return false;
  const trimmed = typeof value === 'string' ? value.trim() : value;
  if (trimmed === '') return false;
  const num = Number(trimmed);
  if (!Number.isInteger(num)) return false;
  return allowZero ? num >= 0 : num > 0;
}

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

  /** Verifica se un dettaglio legato a un parametro numerico di route e' assente, cambiato o ancora in caricamento. */
  _isRouteEntityLoading(operationKey, requestedId, targetId) {
    if (!isValidNumericParam(targetId)) return false;
    return String(requestedId) !== String(targetId) || this._pendingOperations.has(operationKey);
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

  /** Applica lo stato di caricamento prima del fetch (append, caricamento a freddo o rivalidazione con elementi gia' presenti). */
  _beginPaginationLoad(paginationKey, categoryKey, currentPagination, { isAppend, hasRetainedItems }) {
    const setPagination = (pagination) => {
      this.setState(buildPaginationPatch(this.state, paginationKey, categoryKey, pagination));
    };

    if (isAppend) {
      setPagination({ ...currentPagination, loadingMore: true, error: null });
    } else if (!hasRetainedItems) {
      setPagination({ ...currentPagination, loading: true, loadingMore: false, error: null });
    } else if (currentPagination.loading || currentPagination.loadingMore || currentPagination.error) {
      setPagination({ ...currentPagination, loading: false, loadingMore: false, error: null });
    }
  }

  /** Execute a non-append pagination load via runAsync while preserving its isolated error on failure. */
  async _runRefreshPagination(asyncKey, executeLoad, mergeCategoryState, isCurrent, onFailure) {
    /** @type {string|null} */
    let requestError = null;
    const result = await this.runAsync(
      asyncKey,
      async () => {
        try {
          return await executeLoad();
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      mergeCategoryState
    );
    if (result === null && isCurrent() && requestError !== null) {
      onFailure(requestError);
    }
  }

  /**
   * Common pagination handler for category lists (initial multi-page or incremental append).
   * @param {Object} options
   * @param {string} options.categoryKey - Key identifier (e.g. 'upcoming', 'action')
   * @param {string} options.listMapProp - State map property holding category arrays (e.g. 'categoryMovies', 'categorySeries')
   * @param {string} [options.asyncKey] - Operation key for runAsync
   * @param {string} [options.paginationMapProp='categoryPagination'] - State property holding map of pagination objects
   * @param {Function} options.fetchPage - (page) => Promise<{ results: Array<any>, total_pages?: number }>
   * @param {Object} [options.params={}] - Options { page, initialPages, append, language, retainPages }
   * @returns {Promise<Array<any>>}
   */
  async loadPagination({
    categoryKey,
    listMapProp,
    asyncKey = `loadPagination_${categoryKey}`,
    paginationMapProp = 'categoryPagination',
    fetchPage,
    params = {}
  }) {
    // Pianifica le pagine da richiedere e individua lo stato di paginazione corrente della categoria.
    const plan = planPaginationLoad(this.state, {
      categoryKey,
      listMapProp,
      paginationMapProp,
      params,
      defaultLanguage: this.language
    });
    const { isAppend, paginationKey, currentPagination, language, pages } = plan;

    // Evita richieste append duplicate se la categoria e' gia' in caricamento o ha esaurito le pagine.
    if (isAppend && (currentPagination.loadingMore || currentPagination.hasMore === false || this._pendingOperations.has(asyncKey))) {
      return this.state[listMapProp]?.[categoryKey] || [];
    }

    this._beginPaginationLoad(paginationKey, categoryKey, currentPagination, plan);

    // Token di sequenza per ignorare risposte obsolete se parte un nuovo refresh della stessa categoria.
    const requestSeq = (this._requestCounters.get(asyncKey) || 0) + (isAppend ? 0 : 1);
    const isCurrent = () => (this._requestCounters.get(asyncKey) || 0) === requestSeq;
    const patchPagination = (pagination) => buildPaginationPatch(this.state, paginationKey, categoryKey, pagination);

    const executeLoad = async () => {
      // Scarica le pagine richieste in parallelo e le fonde con gli elementi gia' caricati (solo in append).
      const responses = await Promise.all(pages.map((p) => fetchPage(p)));
      const existing = isAppend ? (this.state[listMapProp]?.[categoryKey] || []) : [];
      const { items, pagination } = combinePages(responses, pages, isAppend ? currentPagination : {}, existing);
      /** @type {Record<string, any>} */
      const patch = {
        [listMapProp]: { ...this.state[listMapProp], [categoryKey]: items },
        ...patchPagination({ ...pagination, language, loading: false, error: null })
      };
      return patch;
    };

    // Unisce solo la voce della categoria corrente al commit per non sovrascrivere altre categorie caricate in parallelo.
    const mergeCategoryState = (statePatch) => mergeCategoryPatch(
      this.state, statePatch, categoryKey, [listMapProp, paginationKey]
    );

    try {
      if (isAppend) {
        const nextState = await executeLoad();
        if (isCurrent()) this.setState(mergeCategoryState(nextState));
      } else {
        await this._runRefreshPagination(asyncKey, executeLoad, mergeCategoryState, isCurrent, (requestError) => {
          this.setState(patchPagination({ ...currentPagination, loading: false, loadingMore: false, error: requestError }));
        });
      }
    } catch (error) {
      console.error(`[MediaCatalogViewModel] Error loading pagination for ${categoryKey}:`, error);
      if (isAppend && isCurrent()) {
        this.setState(patchPagination({ ...currentPagination, loadingMore: false, error: error?.message || String(error) }));
      }
    }

    return this.state[listMapProp]?.[categoryKey] || [];
  }
}

export default MediaCatalogViewModel;
