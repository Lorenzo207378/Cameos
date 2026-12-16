import { indexedDBService as defaultStorage, STORES } from '../storage/IndexedDBService.js';
import { normalizeLanguage as normalizeLangTag } from '../utils/language/languages.js';
import {
  isNetworkOnline,
  // ** FUNZIONI DI TEST **
  getOnlineOverride,
  setOnlineOverride
} from '../utils/network/networkStatus.js';
import { isCatalogCacheFresh, CATALOG_CACHE_TTL_MS } from './catalogCache.js';

/**
 * BaseRepository
 * Base class implementing the Network-First with IndexedDB Offline Fallback strategy.
 * - Online: fetches fresh domain objects from Backend API, overwrites IndexedDB cache, returns fresh data.
 * - Fetch error or Offline: falls back to IndexedDB local storage and rehydrates domain models.
 */
export class BaseRepository {
  /**
   * @param {import('../storage/IndexedDBService.js').IndexedDBService} [storage]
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
   * Get current global connectivity override
   * @returns {boolean|null}
   */
  static getGlobalOnlineOverride() {
    return getOnlineOverride();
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
   * @param {string} [config._cacheReason=''] - Optional cache miss/expiry reason for testing logs
   * @returns {Promise<T>}
   */
  async executeWithFallback({ context, fetchRemote, saveLocal, getLocal, _cacheReason = '' }) {
    if (this.isOnline()) {
      try {
        const freshData = await fetchRemote();
        try {
          await saveLocal(freshData);
        } catch (storageError) {
          console.warn(`[Repository] Impossible to save into IndexedDB (${context}):`, storageError);
        }
        const ttlDetails = _cacheReason
          ? ` [${_cacheReason}] | TTL reset: ${CATALOG_CACHE_TTL_MS / 1000}s`
          : '';
        console.info(`[Repository] ONLINE -> ${context}${ttlDetails}`);
        return freshData;
      } catch (networkError) {
        const cachedData = await getLocal();
        if (cachedData !== null && cachedData !== undefined) {
          console.info(`[Repository] LOCAL FALLBACK (network error) -> ${context}`);
          return cachedData;
        }
        throw networkError;
      }
    }

    const cachedData = await getLocal();
    if (cachedData !== null && cachedData !== undefined) {
      console.info(`[Repository] LOCAL FALLBACK (offline) -> ${context}`);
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
   * Read an entity from IndexedDB strictly within the requested language.
   * Prefers a complete record over a summary/basic record in the same language,
   * and returns `null` when no copy exists for that language (no cross-language fallback).
   * @protected
   * @template T
   * @param {string} storeName
   * @param {string} exactKey
   * @param {string} indexName
   * @param {*} indexValue
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} [prefetchedExact]
   * @param {string} [language]
   * @returns {Promise<T|null>}
   */
  async _getLocalEntity(
    storeName,
    exactKey,
    indexName,
    indexValue,
    ModelClass,
    prefetchedExact = undefined,
    language = undefined
  ) {
    const exact = prefetchedExact !== undefined
      ? prefetchedExact
      : await this.storage.get(storeName, exactKey);
    if (exact?.data && exact.isComplete) {
      return new ModelClass(exact.data);
    }

    const lang = this.normalizeLanguage(language);
    const sameLangMatches = (await this.storage.getByIndex(storeName, indexName, indexValue))
      .filter((record) => record?.language === lang && record?.data);

    const preferred = sameLangMatches.find((record) => record.isComplete)
      || (exact?.data ? exact : sameLangMatches[0]);

    return preferred ? new ModelClass(preferred.data) : null;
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
   * @param {boolean} [options.cache=true] - Reuse catalog results until their fixed TTL expires
   * @param {boolean} [options.force=false] - Refresh even when the catalog cache is still fresh
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executePaginatedQuery(queryKey, fetchRemote, ModelClass, { onSaveItems = undefined, cache = true, force = false } = {}) {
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

    return cache
      ? this.executeCatalogQuery({
        storeName: STORES.QUERIES,
        context: queryKey,
        fetchRemote,
        saveLocal,
        getLocal,
        force
      })
      : this.executeWithFallback({ context: queryKey, fetchRemote, saveLocal, getLocal });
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
      console.info(`[Repository] IN-FLIGHT DEDUP -> ${key}`);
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
   * @template T
   * @param {Object} options
   * @param {string} options.storeName
   * @param {string} options.context
   * @param {Function} options.fetchRemote
   * @param {Function} options.saveLocal
   * @param {Function} options.getLocal
   * @param {boolean} [options.force=false]
   * @param {Function} [options.isRecordValid]
   * @returns {Promise<T>}
   */
  async executeCatalogQuery({
    storeName,
    context,
    fetchRemote,
    saveLocal,
    getLocal,
    force = false,
    isRecordValid = () => true
  }) {
    const key = `${storeName}:${context}`;
    return this._dedupeRequest(key, async () => {
      let prefetchedRecord;
      let hasPrefetched = false;
      const getLocalWithPrefetch = async () => (hasPrefetched ? getLocal(prefetchedRecord) : getLocal());

      let cacheReason = force ? 'force refresh' : 'cache miss';
      if (!force) {
        try {
          prefetchedRecord = await this.storage.get(storeName, context);
          hasPrefetched = true;
          const timestamp = prefetchedRecord?.cachedAt ?? prefetchedRecord?.updatedAt;
          const ageMs = Number.isFinite(timestamp) ? Date.now() - timestamp : null;
          if (isRecordValid(prefetchedRecord) && isCatalogCacheFresh(timestamp)) {
            const data = await getLocal(prefetchedRecord);
            if (data !== null && data !== undefined) {
              const ageSec = Math.round((ageMs ?? 0) / 1000);
              const remainingSec = Math.max(0, Math.round((CATALOG_CACHE_TTL_MS - (ageMs ?? 0)) / 1000));
              console.info(
                `[Repository] LOCAL CACHE (TTL HIT) -> ${key} | age: ${ageSec}s, remaining: ${remainingSec}s/${CATALOG_CACHE_TTL_MS / 1000}s`
              );
              return data;
            }
          } else if (prefetchedRecord) {
            if (!isRecordValid(prefetchedRecord)) {
              cacheReason = 'incomplete/invalid record';
            } else if (ageMs !== null) {
              cacheReason = `TTL expired (${Math.round(ageMs / 1000)}s >= ${CATALOG_CACHE_TTL_MS / 1000}s)`;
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
        getLocal: getLocalWithPrefetch,
        _cacheReason: cacheReason
      });
    });
  }

  /**
   * Centralize single-entity detail lookup with complete vs. basic record separation and TTL cache.
   * @protected
   * @template T
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} options
   * @param {string} options.storeName
   * @param {string} options.entityKey
   * @param {number|string} [options.id]
   * @param {string} [options.indexName='id']
   * @param {*} [options.indexValue]
   * @param {Object} [options.extraFields={}]
   * @param {string} [options.language]
   * @param {boolean} options.isComplete
   * @param {boolean} [options.force=false]
   * @param {Function} [options.onSave]
   * @param {Function} options.fetchRemote
   * @returns {Promise<T>}
   */
  async _executeEntityDetails(ModelClass, {
    storeName,
    entityKey,
    id = undefined,
    indexName = 'id',
    indexValue = Number(id),
    extraFields = {},
    language = undefined,
    isComplete,
    force = false,
    onSave = undefined,
    fetchRemote
  }) {
    const lang = this.normalizeLanguage(language);
    const cacheKey = `${entityKey}${isComplete ? '' : ':basic'}`;
    return this.executeCatalogQuery({
      storeName,
      force,
      context: cacheKey,
      isRecordValid: (record) => Boolean(record?.cachedAt) && (!isComplete || Boolean(record?.isComplete)),
      fetchRemote,
      saveLocal: async (freshEntity) => {
        await this.storage.put(storeName, {
          cacheKey,
          ...(id !== undefined && id !== null ? { id: Number(id) } : {}),
          ...extraFields,
          language: lang,
          isComplete,
          cachedAt: Date.now(),
          data: freshEntity
        });
        if (onSave) {
          await onSave(freshEntity, lang);
        }
      },
      getLocal: (prefetchedRecord) => this._getLocalEntity(
        storeName, cacheKey, indexName, indexValue, ModelClass, prefetchedRecord, lang
      )
    });
  }
}

export { STORES };
