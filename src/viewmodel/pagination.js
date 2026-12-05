const DEFAULT_PAGINATION = { page: 1, totalPages: 1, hasMore: true, loadingMore: false };

/**
 * Pianifica il caricamento di una categoria (iniziale, cambio lingua o append) e calcola le pagine da richiedere.
 * @param {Record<string, any>} state
 * @param {Object} options
 * @param {string} options.categoryKey
 * @param {string} options.listMapProp
 * @param {string} [options.paginationMapProp='categoryPagination']
 * @param {Record<string, any>} [options.params={}]
 * @param {string} options.defaultLanguage
 */
export function planPaginationLoad(state, {
  categoryKey,
  listMapProp,
  paginationMapProp = 'categoryPagination',
  params = {},
  defaultLanguage
}) {
  const isAppend = Boolean(params.append);
  const paginationKey = paginationMapProp || 'categoryPagination';
  const currentPagination = state[paginationKey]?.[categoryKey] || DEFAULT_PAGINATION;
  const language = params.language || defaultLanguage;

  // Se la categoria e' gia' caricata nella stessa lingua, conserva il numero di pagine gia' aperte.
  const sameLanguageRetained = Boolean(params.retainPages && currentPagination.language === language);
  const pagesToLoad = sameLanguageRetained
    ? Math.max(params.initialPages || 1, currentPagination.page || 1)
    : Math.max(1, params.initialPages || 1);
  const existingItems = state[listMapProp]?.[categoryKey];
  const hasRetainedItems = sameLanguageRetained && Array.isArray(existingItems) && existingItems.length > 0;

  // In append richiede solo la pagina successiva; in caricamento iniziale genera l'intervallo [start..start+N-1].
  const startPage = params.page || 1;
  const pages = isAppend
    ? [params.page || (currentPagination.page || 1) + 1]
    : Array.from({ length: pagesToLoad }, (_, index) => startPage + index);

  return { isAppend, paginationKey, currentPagination, language, hasRetainedItems, pages };
}

/** Costruisce il patch per aggiornare la paginazione di una sola categoria nella mappa di stato. */
export function buildPaginationPatch(state, paginationKey, categoryKey, pagination) {
  return { [paginationKey]: { ...state[paginationKey], [categoryKey]: pagination } };
}

/** Fonde i patch delle mappe categoria al commit, preservando caricamenti paralleli di altre categorie. */
export function mergeCategoryPatch(state, statePatch, categoryKey, mapProperties) {
  const patch = { ...statePatch };
  for (const property of mapProperties.filter(Boolean)) {
    patch[property] = { ...state[property], [categoryKey]: statePatch[property][categoryKey] };
  }
  return patch;
}

/**
 * Unisce le risposte delle pagine TMDB scaricate in una lista deduplicata e calcola lo stato di paginazione.
 * @param {Array<{ results?: Array<any>, total_pages?: number }>} responses
 * @param {Array<number>} pages
 * @param {{ totalPages?: number }} currentPagination
 * @param {Array<any>} existing
 */
export function combinePages(responses, pages, currentPagination, existing) {
  // Appiattisce i risultati provenienti da tutte le pagine TMDB ricevute.
  const fetchedItems = responses.flatMap((response) => response?.results || []);

  // Fonde gli elementi gia' presenti (`existing`) con quelli nuovi, deduplicando per id e preservando l'ordine.
  const uniqueByKey = new Map();
  for (const item of [...existing, ...fetchedItems]) {
    uniqueByKey.set(item.id ?? `${item.title || item.name}`, item);
  }
  const items = Array.from(uniqueByKey.values());

  // Calcola pagina finale raggiunta, totale pagine disponibili e disponibilita' di ulteriori pagine.
  const totals = responses
    .map((response) => response?.total_pages)
    .filter((total) => total !== null && total !== undefined);
  const totalPages = totals.length ? Math.max(...totals) : currentPagination.totalPages || 1;
  const page = pages[pages.length - 1] || 1;
  const hasMore = page < totalPages;

  return { items, pagination: { page, totalPages, hasMore, loadingMore: false } };
}
