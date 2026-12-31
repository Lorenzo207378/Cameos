import { normalizeLanguage } from '../../utils/language/languages.js';
import { getMediaTargetKey } from '../../utils/media/mediaReference.js';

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
 * @property {boolean} [append]
 * @property {string} [language]
 * @property {boolean} [force]
 */

function getItemKey(item) {
  if (item.mediaType || item.targetKey) return getMediaTargetKey(item);
  return String(item.id ?? (item.title || item.name));
}

/**
 * Unisce gli elementi della nuova pagina evitando duplicati (in caso di append) e calcola il nuovo stato di paginazione.
 * @param {{ results?: Array<any>, total_pages?: number }|null|undefined} response
 * @param {number} page
 * @param {Array<any>} existingItems
 * @param {number} fallbackTotalPages
 */
function mergePage(response, page, existingItems, fallbackTotalPages) {
  const itemsByKey = new Map();

  // Mantiene prima gli elementi gia' caricati (in caso di append) preservandone l'ordine.
  for (const item of existingItems) {
    itemsByKey.set(getItemKey(item), item);
  }
  for (const item of response?.results || []) {
    itemsByKey.set(getItemKey(item), item);
  }

  const totalPages = response?.total_pages ?? fallbackTotalPages;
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
 * Gestisce il caricamento di una singola pagina di categoria (iniziale, cambio lingua, retry o append).
 * @param {PaginatedViewModel} vm
 * @param {Object} options
 * @param {string} options.categoryKey - Key identifier (e.g. 'upcoming', 'action')
 * @param {string} options.listMapProp - State map property holding category arrays (e.g. 'categoryMovies', 'categorySeries')
 * @param {string} [options.asyncKey] - Sequence counter key for stale-response protection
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
  const language = normalizeLanguage(params.language || vm.language);
  const current = vm.state.categoryPagination?.[categoryKey];
  const currentItems = vm.state[listMapProp]?.[categoryKey] || [];

  // In append: blocca se la categoria non e' pronta, sta gia' caricando, ha cambiato lingua o ha finito le pagine.
  if (isAppend) {
    if (!current || current.page < 1 || current.loading || current.loadingMore || !current.hasMore || current.language !== language) {
      return currentItems;
    }
  } else if (!params.force && current && current.page > 0 && current.language === language && !current.loading && !current.loadingMore && !current.error) {
    // Categoria gia' caricata in memoria nella stessa lingua: evita richieste e flash superflui su back-nav.
    return currentItems;
  }

  const targetPage = isAppend ? (params.page || (current?.page || 0) + 1) : (params.page || 1);

  /** @param {(prev: CategoryPaginationState|undefined) => CategoryPaginationState} updater */
  const updateCategoryPagination = (updater) => {
    vm.setState((prev) => {
      /** @type {CatalogPaginationState} */
      const prevState = prev;
      return {
        categoryPagination: {
          ...prevState.categoryPagination,
          [categoryKey]: updater(prevState.categoryPagination?.[categoryKey])
        }
      };
    });
  };

  // Token sequenziale: un nuovo refresh invalida eventuali append o refresh precedenti ancora in volo.
  const prevSeq = vm._requestCounters.get(asyncKey) || 0;
  const requestSeq = isAppend ? prevSeq : prevSeq + 1;
  if (!isAppend) {
    vm._requestCounters.set(asyncKey, requestSeq);
  }
  const isCurrentRequest = () => (vm._requestCounters.get(asyncKey) || 0) === requestSeq;

  updateCategoryPagination((prev) => ({
    page: prev?.page ?? 0,
    totalPages: prev?.totalPages ?? 0,
    hasMore: prev?.hasMore ?? false,
    ...(prev?.language ? { language: prev.language } : {}),
    loading: !isAppend,
    loadingMore: isAppend,
    error: null
  }));

  try {
    const response = await fetchPage(targetPage);
    if (!isCurrentRequest()) {
      return vm.state[listMapProp]?.[categoryKey] || [];
    }

    const existing = isAppend ? (vm.state[listMapProp]?.[categoryKey] || []) : [];
    const fallbackTotal = isAppend ? (current?.totalPages || 1) : 1;
    const { items, pagination } = mergePage(response, targetPage, existing, fallbackTotal);

    vm.setState((prev) => {
      /** @type {CatalogPaginationState} */
      const prevState = prev;
      return {
        [listMapProp]: { ...prevState[listMapProp], [categoryKey]: items },
        categoryPagination: {
          ...prevState.categoryPagination,
          [categoryKey]: { ...pagination, language, loading: false, error: null }
        }
      };
    });
  } catch (error) {
    console.error(`[${vm.constructor.name}] Error loading pagination for ${categoryKey}:`, error);
    if (isCurrentRequest()) {
      const message = error instanceof Error ? error.message : String(error);
      updateCategoryPagination((prev) => ({
        page: prev?.page ?? 0,
        totalPages: prev?.totalPages ?? 0,
        hasMore: prev?.hasMore ?? false,
        ...(prev?.language ? { language: prev.language } : {}),
        loading: false,
        loadingMore: false,
        error: message
      }));
    }
  }

  return vm.state[listMapProp]?.[categoryKey] || [];
}
