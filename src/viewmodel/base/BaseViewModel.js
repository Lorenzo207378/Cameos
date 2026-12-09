import { isNetworkOnline } from '../../utils/networkStatus.js';
import { normalizeLanguage as normalizeLangTag } from '../../utils/language/languages.js';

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
 * @typedef {Object} BaseViewModelState
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * BaseViewModel
 * Core MVVM ViewModel base class bridging Repositories and React UI Views.
 * - Maintains immutable observable UI state (`loading`, `error`, `isOffline`, `language`).
 * - Compatible with React 18/19 `useSyncExternalStore(vm.subscribe, vm.getSnapshot)`.
 * - Prevents race conditions on concurrent async operations via request sequence tracking.
 */
export class BaseViewModel {
  /**
   * @param {Object} [initialState={}]
   * @param {Object} [options={}]
   * @param {string} [options.language='it-IT']
   */
  constructor(initialState = {}, { language = 'it-IT' } = {}) {
    this._listeners = new Set();
    this._requestCounters = new Map();
    this._pendingOperations = new Set();
    /** @protected */
    this._language = this.normalizeLanguage(language);

    /**
     * @protected
     * @type {Readonly<BaseViewModelState & Record<string, any>>}
     */
    this._state = Object.freeze({
      loading: false,
      error: null,
      isOffline: !isNetworkOnline(),
      language: this._language,
      ...initialState
    });

    this.setState = this.setState.bind(this);
    this.runAsync = this.runAsync.bind(this);
  }

  /**
   * Normalize language code ('it' | 'it-IT' -> 'it-IT', 'en' | 'en-US' -> 'en-US')
   * @param {string} [language='it-IT']
   * @returns {string}
   */
  normalizeLanguage(language = 'it-IT') {
    return normalizeLangTag(language);
  }

  /**
   * Subscribe a listener to state changes (used by React `useSyncExternalStore`)
   * @param {() => void} listener
   * @returns {() => void} Unsubscribe function
   */
  subscribe = (listener) => {
    this._listeners.add(listener);
    return () => {
      this._listeners.delete(listener);
    };
  };

  /**
   * Return current immutable state snapshot (used by React `useSyncExternalStore`)
   * @returns {Readonly<BaseViewModelState & Record<string, any>>}
   */
  getSnapshot = () => {
    return this._state;
  };

  /**
   * Convenience getter for current state
   * @returns {Readonly<BaseViewModelState & Record<string, any>>}
   */
  get state() {
    return this._state;
  }

  /**
   * Convenience getter for active language
   * @returns {string}
   */
  get language() {
    return this._language;
  }

  /**
   * Update state immutably and notify all subscribed Views
   * @param {Record<string, any>|((state: Readonly<BaseViewModelState & Record<string, any>>) => Record<string, any>)} updater
   */
  setState(updater) {
    const partial = typeof updater === 'function' ? updater(this._state) : updater;
    if (!partial || typeof partial !== 'object') return;

    // Unisce il patch allo stato corrente e aggiorna il flag offline se non esplicitato dal chiamante.
    const isOfflineVal = partial.isOffline !== undefined ? partial.isOffline : !isNetworkOnline();
    /** @type {BaseViewModelState & Record<string, any>} */
    const nextState = {
      ...this._state,
      ...partial,
      isOffline: isOfflineVal
    };

    // Confronto shallow: evita nuovi snapshot e re-render superflui se nessun campo e' cambiato.
    const prev = this._state;
    const nextKeys = Object.keys(nextState);
    const changed = Object.keys(prev).length !== nextKeys.length ||
      nextKeys.some((key) => prev[key] !== nextState[key]);

    if (!changed) return;

    this._state = Object.freeze(nextState);

    for (const listener of this._listeners) {
      listener();
    }
  }

  /**
   * Set active language for subsequent repository requests
   * @param {string} language
   */
  setLanguage = (language) => {
    const normalized = this.normalizeLanguage(language);
    if (normalized !== this._language) {
      this._language = normalized;
      this.setState({ language: normalized });
    }
  };

  /**
   * Clear current error state
   */
  clearError = () => {
    if (this._state.error !== null) {
      this.setState({ error: null });
    }
  };

  /**
   * Refresh connectivity status in state
   * @param {boolean} [isOnline]
   */
  updateConnectivity = (isOnline = isNetworkOnline()) => {
    this.setState({ isOffline: !isOnline });
  };

  /**
   * Verifica se un dettaglio legato a un parametro numerico di route e' assente, cambiato o ancora in caricamento.
   * @protected
   * @param {string} operationKey
   * @param {number|string|null|undefined} requestedId
   * @param {number|string|null|undefined} targetId
   * @returns {boolean}
   */
  _isEntityDetailLoading(operationKey, requestedId, targetId) {
    if (!isValidNumericParam(targetId)) return false;
    return String(requestedId) !== String(targetId) || this._pendingOperations.has(operationKey);
  }

  /**
   * Execute an asynchronous Repository operation with automatic loading/error management
   * and stale-request cancellation guard.
   * @template T
   * @param {string} operationKey - Unique key to guard against out-of-order responses
   * @param {() => Promise<T>} task - Async function invoking Repository
   * @param {Function} [mapResultToState] - Optional state reducer on success
   * @returns {Promise<T|null>}
   */
  async runAsync(operationKey, task, mapResultToState) {
    // Registra un token sequenziale per questa operazione e la marca come pendente.
    const currentSeq = (this._requestCounters.get(operationKey) || 0) + 1;
    this._requestCounters.set(operationKey, currentSeq);
    this._pendingOperations.add(operationKey);

    this.setState({
      loading: true,
      error: null,
      isOffline: !isNetworkOnline()
    });

    try {
      const result = await task();

      // Scarta risposte obsolete se nel frattempo e' partita una nuova chiamata sulla stessa operationKey.
      if (this._requestCounters.get(operationKey) !== currentSeq) {
        return result;
      }

      this._pendingOperations.delete(operationKey);
      const nextPartial = mapResultToState ? mapResultToState(result) : {};
      this.setState({
        ...nextPartial,
        loading: this._pendingOperations.size > 0,
        error: null,
        isOffline: !isNetworkOnline()
      });

      return result;
    } catch (err) {
      if (this._requestCounters.get(operationKey) === currentSeq) {
        this._pendingOperations.delete(operationKey);
        this.setState({
          loading: this._pendingOperations.size > 0,
          error: err?.message || String(err),
          isOffline: !isNetworkOnline()
        });
      }
      return null;
    }
  }
}

export default BaseViewModel;
