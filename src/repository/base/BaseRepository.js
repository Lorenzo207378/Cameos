import { indexedDBService as defaultStorage, STORES } from '../../storage/IndexedDBService.js';
import { normalizeLanguage as normalizeLangTag } from '../../utils/language/languages.js';
import {
  isNetworkOnline,
  // ** FUNZIONI DI TEST **
  setOnlineOverride
} from '../../utils/network/networkStatus.js';
import { isCatalogCacheFresh } from './catalogCache.js';

/**
 * BaseRepository
 * Base class implementing the Network-First with IndexedDB Offline Fallback strategy.
 * - Online: fetches fresh domain objects from Backend API, overwrites IndexedDB cache, returns fresh data.
 * - Fetch error or Offline: falls back to IndexedDB local storage and rehydrates domain models.
 */
export class BaseRepository {
  /**
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(storage = defaultStorage) {
    this.storage = storage;
    this._catalogRequests = new Map();

    // ** PARAMETRI DI TEST **
    /** @type {boolean|null} */
    this._onlineOverride = null;
    // ** FINE PARAMETRI DI TEST **
  }

  /**
   * Check whether network connectivity is currently available
   * @returns {boolean}
   */
  isOnline() {
    // ** PARAMETRI DI TEST **
    if (typeof this._onlineOverride === 'boolean') {
      return this._onlineOverride;
    }
    // ** FINE PARAMETRI DI TEST **

    return isNetworkOnline();
  }




  // ** FUNZIONI DI TEST **
  /**
   * Set global connectivity override for all repositories (pass null to restore browser state)
   * @param {boolean|null} isOnline
   */
  static setGlobalOnlineOverride(isOnline) {
    setOnlineOverride(isOnline);
  }

  /**
   * Set instance connectivity override (pass null to restore global/browser state)
   * @param {boolean|null} isOnline
   */
  setOnlineOverride(isOnline) {
    this._onlineOverride = isOnline;
  }
  // ** FINE FUNZIONI DI TEST **




  /**
   * Verifica la presenza di connettività prima di eseguire operazioni online-only.
   * @protected
   * @param {string} action
   */
  _requireOnline(action) {
    if (!this.isOnline()) {
      throw new Error(`Connettività assente: impossibile ${action} offline`);
    }
  }

  /**
   * Aggiorna la cache locale in modalità best-effort dopo un commit remoto riuscito.
   * @protected
   * @param {string} label
   * @param {() => Promise<unknown>} task
   * @returns {Promise<void>}
   */
  async _cacheBestEffort(label, task) {
    try {
      await task();
    } catch (err) {
      console.warn(`[${this.constructor.name}] Impossibile aggiornare la cache locale (${label}):`, err);
    }
  }

  /**
   * Normalize language tag ('it'|'it-IT' -> 'it-IT', 'en'|'en-US' -> 'en-US')
   * @param {string} [language='it-IT']
   * @returns {string}
   */
  normalizeLanguage(language = 'it-IT') {
    return normalizeLangTag(language);
  }

  /**
   * Build cache key from prefix and parameter object
   * @param {string} prefix
   * @param {Object} [params={}]
   * @returns {string}
   */
  buildCacheKey(prefix, params = {}) {
    const sortedEntries = Object.entries(params)
      .filter(([, val]) => val !== undefined && val !== null && val !== '')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${String(v).trim()}`);

    return sortedEntries.length > 0 ? `${prefix}:${sortedEntries.join('&')}` : prefix;
  }

  /**
   * Execute an operation using Network-First strategy and automatic fallback to IndexedDB
   * @template T
   * @param {Object} config
   * @param {string} config.context - Human-readable operation description
   * @param {Function} config.fetchRemote - Remote API call returning domain model(s)
   * @param {Function} config.saveLocal - Persists/overwrites fresh data into IndexedDB
   * @param {Function} config.getLocal - Reads and rehydrates domain model(s) from IndexedDB
   * @returns {Promise<T>}
   */
  async executeWithFallback({ context, fetchRemote, saveLocal, getLocal }) {
    if (this.isOnline()) {
      try {
        const freshData = await fetchRemote();
        try {
          await saveLocal(freshData);
        } catch (storageError) {
          console.warn(`[Repository] Impossible to save into IndexedDB (${context}):`, storageError);
        }
        return freshData;
      } catch (networkError) {
        const cachedData = await getLocal();
        if (cachedData !== null && cachedData !== undefined) {
          return cachedData;
        }
        throw networkError;
      }
    }

    const cachedData = await getLocal();
    if (cachedData !== null && cachedData !== undefined) {
      return cachedData;
    }

    throw new Error(`Connettività assente e nessun dato locale in cache per: ${context}`);
  }

  /**
   * Persist individual entities from a paginated list only when absent in local storage.
   * @protected
   * @param {string} storeName
   * @param {Array<Object>|undefined} items
   * @param {string|undefined} language
   * @param {Function} buildKey
   * @returns {Promise<void>}
   */
  async _cacheEntitiesFromList(storeName, items, language, buildKey) {
    const lang = this.normalizeLanguage(language);
    const recordsToPut = [];

    for (const item of items || []) {
      if (!item || item.id === null || item.id === undefined) continue;
      const cacheKey = buildKey(item.id, lang);

      recordsToPut.push({
        cacheKey,
        id: Number(item.id),
        language: lang,
        isComplete: false,
        data: item
      });
    }

    if (recordsToPut.length > 0) {
      // List summaries insert incomplete records only when absent, never overwriting existing entries.
      await this.storage.putMany(storeName, recordsToPut, { shouldReplace: (existing) => !existing });
    }
  }

  /**
   * Execute a paginated query with automatic `STORES.QUERIES` caching and optional entity list caching
   * @protected
   * @template T
   * @param {string} queryKey
   * @param {Function} fetchRemote
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} [options={}]
   * @param {Function} [options.onSaveItems] - Receives the fresh results to cache them as individual entities
   * @param {boolean} [options.force=false] - Refresh even when the catalog cache is still fresh
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  _executePaginatedQuery(queryKey, fetchRemote, ModelClass, { onSaveItems = undefined, force = false } = {}) {
    const saveLocal = async (freshResponse) => {
      await this.storage.put(STORES.QUERIES, {
        cacheKey: queryKey,
        data: freshResponse
      });
      if (onSaveItems) {
        await onSaveItems(freshResponse.results || []);
      }
    };

    const getLocal = async (prefetchedRecord) => {
      const cached = prefetchedRecord !== undefined
        ? prefetchedRecord
        : await this.storage.get(STORES.QUERIES, queryKey);
      if (!cached?.data) return null;
      return {
        ...cached.data,
        results: (cached.data.results || []).map((item) => new ModelClass(item))
      };
    };

    return this._executeCatalogQuery({
      storeName: STORES.QUERIES,
      context: queryKey,
      fetchRemote,
      saveLocal,
      getLocal,
      force
    });
  }

  /**
   * Deduplica richieste concorrenti con la stessa chiave in-flight.
   * @protected
   * @template T
   * @param {string} key
   * @param {() => Promise<T>} task
   * @returns {Promise<T>}
   */
  async _dedupeRequest(key, task) {
    if (this._catalogRequests.has(key)) {
      return this._catalogRequests.get(key);
    }

    const request = task();
    this._catalogRequests.set(key, request);
    try {
      return await request;
    } finally {
      this._catalogRequests.delete(key);
    }
  }

  /**
   * Reuse fresh catalog records and share simultaneous requests for the same query.
   * @protected
   * @template T
   * @param {Object} options
   * @param {string} options.storeName
   * @param {string} options.context
   * @param {string} [options.requestKey] In-flight identity when different requests share a cache entry.
   * @param {Function} options.fetchRemote
   * @param {Function} options.saveLocal
   * @param {Function} options.getLocal
   * @param {boolean} [options.force=false]
   * @param {Function} [options.isRecordValid]
   * @returns {Promise<T>}
   */
  _executeCatalogQuery({
    storeName,
    context,
    requestKey = context,
    fetchRemote,
    saveLocal,
    getLocal,
    force = false,
    isRecordValid = () => true
  }) {
    const key = `${storeName}:${requestKey}`;
    return this._dedupeRequest(key, async () => {
      let prefetchedRecord;
      let hasPrefetched = false;
      const getLocalWithPrefetch = () => (hasPrefetched ? getLocal(prefetchedRecord) : getLocal());

      if (!force) {
        try {
          prefetchedRecord = await this.storage.get(storeName, context);
          hasPrefetched = true;
          const timestamp = prefetchedRecord?.cachedAt ?? prefetchedRecord?.updatedAt;
          if (isRecordValid(prefetchedRecord) && isCatalogCacheFresh(timestamp)) {
            const data = await getLocal(prefetchedRecord);
            if (data !== null && data !== undefined) {
              return data;
            }
          }
        } catch {
          // An unavailable local store must not prevent an online request.
        }
      }
      return this.executeWithFallback({
        context,
        fetchRemote,
        saveLocal,
        getLocal: getLocalWithPrefetch
      });
    });
  }

  /**
   * Store one record per entity and language. Expired records are always replaced by fresh fetches;
   * lightweight responses never overwrite a still-fresh full detail record.
   * @protected
   * @template T
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} options
   * @param {string} options.storeName
   * @param {string} options.entityKey
   * @param {number|string} [options.id]
   * @param {Object} [options.extraFields={}]
   * @param {string} [options.language]
   * @param {boolean} options.isComplete
   * @param {boolean} [options.force=false]
   * @param {Function} [options.serialize]
   * @param {Function} [options.onSave]
   * @param {Function} [options.onLoad]
   * @param {Function} options.fetchRemote
   * @returns {Promise<T>}
   */
  async _executeEntityDetails(ModelClass, {
    storeName,
    entityKey,
    id = undefined,
    extraFields = {},
    language = undefined,
    isComplete,
    force = false,
    serialize = undefined,
    onSave = undefined,
    onLoad = undefined,
    fetchRemote
  }) {
    const lang = this.normalizeLanguage(language);
    return this._executeCatalogQuery({
      storeName,
      force,
      context: entityKey,
      requestKey: isComplete ? `full:${entityKey}` : entityKey,
      isRecordValid: (record) => !isComplete || Boolean(record?.isComplete && record.cachedAt),
      fetchRemote,
      saveLocal: async (freshEntity) => {
        const record = {
          cacheKey: entityKey,
          ...(id !== undefined && id !== null ? { id: Number(id) } : {}),
          ...extraFields,
          language: lang,
          isComplete,
          cachedAt: Date.now(),
          data: serialize ? serialize(freshEntity) : freshEntity
        };
        if (isComplete) {
          await this.storage.put(storeName, record);
        } else {
          await this.storage.putMany(storeName, [record], {
            shouldReplace: (existing) => !existing?.isComplete || !isCatalogCacheFresh(existing.cachedAt ?? existing.updatedAt)
          });
        }
        if (onSave) {
          await onSave(freshEntity, lang);
        }
      },
      getLocal: async (prefetchedRecord) => {
        const record = prefetchedRecord !== undefined
          ? prefetchedRecord
          : await this.storage.get(storeName, entityKey);
        if (!record?.data || record.language !== lang) return null;
        const extra = onLoad ? await onLoad(record.data) : null;
        return new ModelClass(extra ? { ...record.data, ...extra } : record.data);
      }
    });
  }
}

export { STORES };
