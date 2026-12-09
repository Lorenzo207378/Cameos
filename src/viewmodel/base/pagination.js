/**
 * @typedef {Object} CategoryPaginationState
 * @property {number} page
 * @property {number} totalPages
 * @property {boolean} hasMore
 * @property {boolean} loadingMore
 * @property {boolean} [loading]
 * @property {string|null} [error]
 * @property {string} [language]
 */

/**
 * @typedef {import('./BaseViewModel.js').BaseViewModelState & {
 *   categoryPagination?: Record<string, CategoryPaginationState>
 * } & Record<string, any>} CatalogPaginationState
 */

/**
 * @typedef {import('./BaseViewModel.js').BaseViewModel & {
 *   state: Readonly<CatalogPaginationState>
 * }} PaginatedViewModel
 */

/**
 * @typedef {Object} PaginationParams
 * @property {number} [page]
 * @property {number} [initialPages]
 * @property {boolean} [append]
 * @property {string} [language]
 * @property {boolean} [retainPages]
 */

/** @type {CategoryPaginationState} */
const DEFAULT_PAGINATION = {
  page: 1,
  totalPages: 1,
  hasMore: true,
  loadingMore: false
};

/**
 * Calcola la lista delle pagine da richiedere (pagina successiva in append o blocco iniziale).
 * @param {boolean} isAppend
 * @param {number|undefined} requestedPage
 * @param {number} pagesToLoad
 * @param {number} currentPage
 * @returns {Array<number>}
 */
function buildPageNumbers(isAppend, requestedPage, pagesToLoad, currentPage) {
  if (isAppend) {
    const nextPage = requestedPage || currentPage + 1;
    return [nextPage];
  }

  const startPage = requestedPage || 1;
  const pages = [];
  for (let i = 0; i < pagesToLoad; i += 1) {
    pages.push(startPage + i);
  }
  return pages;
}

/**
 * Unisce gli elementi delle pagine scaricate evitando duplicati e calcola il nuovo stato di paginazione.
 * @param {Array<{ results?: Array<any>, total_pages?: number }>} responses
 * @param {Array<number>} pages
 * @param {number} fallbackTotalPages
 * @param {Array<any>} existingItems
 */
function combinePages(responses, pages, fallbackTotalPages, existingItems) {
  const itemsByKey = new Map();

  // Mantiene prima gli elementi gia' caricati (in caso di append) preservandone l'ordine.
  for (const item of existingItems) {
    const key = item.id ?? `${item.title || item.name}`;
    itemsByKey.set(key, item);
  }

  let maxTotalPages = null;
  for (const response of responses) {
    const results = response?.results || [];
    for (const item of results) {
      const key = item.id ?? `${item.title || item.name}`;
      itemsByKey.set(key, item);
    }

    const total = response?.total_pages;
    if (total !== null && total !== undefined) {
      if (maxTotalPages === null || total > maxTotalPages) {
        maxTotalPages = total;
      }
    }
  }

  const totalPages = maxTotalPages !== null ? maxTotalPages : (fallbackTotalPages || 1);
  const page = pages[pages.length - 1] || 1;

  return {
    items: Array.from(itemsByKey.values()),
    pagination: {
      page,
      totalPages,
      hasMore: page < totalPages,
      loadingMore: false
    }
  };
}

/**
 * Aggiorna lo stato di caricamento prima del fetch senza flash di skeleton su rivisita nella stessa lingua.
 * @param {(next: CategoryPaginationState) => void} setCategoryPagination
 * @param {CategoryPaginationState} current
 * @param {boolean} isAppend
 * @param {boolean} hasRetainedItems
 */
function applyLoadingState(setCategoryPagination, current, isAppend, hasRetainedItems) {
  if (isAppend) {
    setCategoryPagination({ ...current, loadingMore: true, error: null });
    return;
  }

  if (!hasRetainedItems) {
    setCategoryPagination({ ...current, loading: true, loadingMore: false, error: null });
    return;
  }

  if (current.loading || current.loadingMore || current.error) {
    setCategoryPagination({ ...current, loading: false, loadingMore: false, error: null });
  }
}

/**
 * Gestisce il caricamento paginato di una categoria (caricamento iniziale, cambio lingua o append).
 * @param {PaginatedViewModel} vm
 * @param {Object} options
 * @param {string} options.categoryKey - Key identifier (e.g. 'upcoming', 'action')
 * @param {string} options.listMapProp - State map property holding category arrays (e.g. 'categoryMovies', 'categorySeries')
 * @param {string} [options.asyncKey] - Operation key for runAsync
 * @param {(page: number) => Promise<{ results?: Array<any>, total_pages?: number }>} options.fetchPage
 * @param {PaginationParams} [options.params={}]
 * @returns {Promise<Array<any>>}
 */
export async function loadCategoryPagination(vm, {
  categoryKey,
  listMapProp,
  asyncKey = `loadPagination_${categoryKey}`,
  fetchPage,
  params = {}
}) {
  const isAppend = Boolean(params.append);
  const current = vm.state.categoryPagination?.[categoryKey] || DEFAULT_PAGINATION;
  const language = params.language || vm.language;
  const currentItems = vm.state[listMapProp]?.[categoryKey] || [];

  // Evita richieste append duplicate se la categoria e' gia' in caricamento o ha esaurito le pagine.
  if (isAppend) {
    const alreadyLoading = current.loadingMore || vm._pendingOperations.has(asyncKey);
    if (alreadyLoading || current.hasMore === false) {
      return currentItems;
    }
  }

  const keepSameLanguage = Boolean(params.retainPages && current.language === language);
  const hasRetainedItems = keepSameLanguage && currentItems.length > 0;
  let pagesToLoad = params.initialPages || 1;
  if (keepSameLanguage && (current.page || 1) > pagesToLoad) {
    pagesToLoad = current.page || 1;
  }
  if (pagesToLoad < 1) {
    pagesToLoad = 1;
  }

  const pages = buildPageNumbers(isAppend, params.page, pagesToLoad, current.page || 1);

  const setCategoryPagination = (nextPagination) => {
    vm.setState((prev) => {
      /** @type {CatalogPaginationState} */
      const prevState = prev;
      return {
        categoryPagination: {
          ...prevState.categoryPagination,
          [categoryKey]: nextPagination
        }
      };
    });
  };

  applyLoadingState(setCategoryPagination, current, isAppend, hasRetainedItems);

  // Token sequenziale per scartare risposte obsolete se parte un nuovo refresh della stessa categoria.
  const baseSeq = vm._requestCounters.get(asyncKey) || 0;
  const requestSeq = isAppend ? baseSeq : baseSeq + 1;
  const isCurrentRequest = () => (vm._requestCounters.get(asyncKey) || 0) === requestSeq;

  const fetchPages = async () => {
    const responses = await Promise.all(pages.map((pageNumber) => fetchPage(pageNumber)));
    const existing = isAppend ? (vm.state[listMapProp]?.[categoryKey] || []) : [];
    const fallbackTotal = isAppend ? (current.totalPages || 1) : 1;
    return combinePages(responses, pages, fallbackTotal, existing);
  };

  const buildCommitPatch = ({ items, pagination }) => ({
    [listMapProp]: { ...vm.state[listMapProp], [categoryKey]: items },
    categoryPagination: {
      ...vm.state.categoryPagination,
      [categoryKey]: { ...pagination, language, loading: false, error: null }
    }
  });

  if (isAppend) {
    try {
      const loaded = await fetchPages();
      if (isCurrentRequest()) {
        vm.setState(buildCommitPatch(loaded));
      }
    } catch (error) {
      console.error(`[MediaCatalogViewModel] Error loading pagination for ${categoryKey}:`, error);
      if (isCurrentRequest()) {
        const message = error instanceof Error ? error.message : String(error);
        setCategoryPagination({ ...current, loadingMore: false, error: message });
      }
    }
    return vm.state[listMapProp]?.[categoryKey] || [];
  }

  /** @type {string|null} */
  let requestError = null;
  const result = await vm.runAsync(
    asyncKey,
    async () => {
      try {
        return await fetchPages();
      } catch (error) {
        requestError = error instanceof Error ? error.message : String(error);
        throw error;
      }
    },
    buildCommitPatch
  );

  if (result === null && isCurrentRequest() && requestError !== null) {
    setCategoryPagination({ ...current, loading: false, loadingMore: false, error: requestError });
  }

  return vm.state[listMapProp]?.[categoryKey] || [];
}
