import { BaseViewModel } from '../base/BaseViewModel.js';
import { userRepository as defaultUserRepository } from '../../repository/user/UserRepository.js';
import { PREFERENCE_FIELDS } from '../../models/User.js';
import { isSameMediaTarget, normalizeMediaReference } from '../../models/utils/modelUtils.js';

/**
 * Restituisce true se `next` ha un `updatedAt` strettamente precedente a `prev`.
 * @param {Object|null|undefined} prev
 * @param {Object|null|undefined} next
 * @returns {boolean}
 */
const isOlderSnapshot = (prev, next) =>
  Boolean(prev?.updatedAt && next?.updatedAt && String(prev.updatedAt) > String(next.updatedAt));

const EMPTY_USER_STATE = Object.freeze({
  currentUser: null,
  loadedUid: null
});

/**
 * @typedef {Object} UserViewModelState
 * @property {import('../../models/User.js').User|null} currentUser
 * @property {string|null} loadedUid
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

/**
 * UserViewModel
 * ViewModel MVVM dedicato esclusivamente al profilo utente e alle preferenze personali.
 */
export class UserViewModel extends BaseViewModel {
  /** @type {import('../../repository/user/UserRepository.js').UserRepository} */
  repository;

  /**
   * @param {import('../../repository/user/UserRepository.js').UserRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultUserRepository, options = {}) {
    super({ ...EMPTY_USER_STATE }, options);
    this.repository = repository;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {UserViewModelState}
   */
  get state() {
    return /** @type {UserViewModelState} */ (super.state);
  }

  /**
   * Invalida tutte le operazioni pendenti e azzera lo stato al cambio account o logout.
   * @param {import('../../models/User.js').User|Object|null} [currentUser=null]
   */
  _invalidateAndReset(currentUser = null) {
    for (const key of this._pendingOperations) {
      this._requestCounters.set(key, (this._requestCounters.get(key) || 0) + 1);
    }
    this._pendingOperations.clear();
    this.setState({ ...EMPTY_USER_STATE, currentUser, loading: false, error: null });
  }

  /**
   * Sincronizza lo stato da un utente già caricato (es. AuthContext).
   * Invalida le operazioni pendenti al logout o cambio account e ignora snapshot obsoleti o parziali.
   * @param {import('../../models/User.js').User|Object|null} user
   */
  syncFromUser = (user) => {
    const prev = this.state.currentUser;
    if (!user) {
      if (prev || this._pendingOperations.size > 0 || this.state.loadedUid !== null || this.state.loading || this.state.error) {
        this._invalidateAndReset(null);
      }
      return;
    }

    if ((prev?.uid ?? null) !== (user.uid ?? null)) {
      this._invalidateAndReset(user);
      return;
    }

    const prevIsDomain = Array.isArray(prev?.watchlist);
    const nextIsDomain = Array.isArray(user?.watchlist);
    if (!nextIsDomain && prevIsDomain) return;
    if (prev === user || (prevIsDomain && isOlderSnapshot(prev, user))) return;

    this.setState({ currentUser: user });
  };

  /**
   * Carica il profilo utente (personale o visitatore) tramite `UserRepository`.
   * Riutilizza lo stato in memoria se `loadedUid === uid` e `!force`.
   * @param {string} uid
   * @param {{ isVisitor?: boolean, force?: boolean }} [options={}]
   * @returns {Promise<import('../../models/User.js').User|null>}
   */
  loadUser = (uid, { isVisitor = false, force = false } = {}) => {
    if (!uid) {
      this._invalidateAndReset(null);
      return Promise.resolve(null);
    }

    if (!force && this.state.loadedUid === uid) {
      return Promise.resolve(this.state.currentUser);
    }

    if (this.state.currentUser?.uid && this.state.currentUser.uid !== uid) {
      this.setState({ ...EMPTY_USER_STATE });
    }

    return this.runAsync(
      'loadUser',
      () => (isVisitor ? this.repository.getVisitorProfile(uid) : this.repository.getUser(uid)),
      (user) => {
        const prev = this.state.currentUser;
        if (user && prev?.uid === uid && isOlderSnapshot(prev, user)) {
          return { loadedUid: uid };
        }
        return {
          currentUser: user ?? null,
          loadedUid: uid
        };
      }
    );
  };

  /**
   * Aggiunge o rimuove un media da una lista preferenze (`watchlist`, `favorites`, `watched`)
   * con `operationKey` isolata per target, aggiornando lo stato solo dopo conferma remota.
   * Restituisce `{ user: null, error: null }` se l'operazione è stata superata o appartiene a un altro account.
   * @param {'watchlist'|'favorites'|'watched'} listKey
   * @param {*} item
   * @returns {Promise<{ user: import('../../models/User.js').User|null, error: string|null }>}
   */
  togglePreference = async (listKey, item) => {
    const currentUser = this.state.currentUser;
    const uid = currentUser?.uid ?? null;
    if (!uid) return { user: null, error: 'Nessun utente attivo' };

    if (!PREFERENCE_FIELDS.includes(listKey)) {
      return { user: null, error: `Lista preferenze non valida: ${listKey}` };
    }

    let target;
    try {
      target = normalizeMediaReference(item);
    } catch (err) {
      return { user: null, error: err instanceof Error ? err.message : String(err) };
    }

    const currentList = currentUser?.[listKey] || [];
    const isAdded = !currentList.some((entry) => isSameMediaTarget(entry, target));
    const opKey = `pref:${listKey}:${target.targetKey}`;
    const expectedSeq = (this._requestCounters.get(opKey) || 0) + 1;
    let opError = null;

    const updated = await this.runAsync(
      opKey,
      async () => {
        try {
          return await this.repository.changePreference(uid, listKey, target, isAdded);
        } catch (err) {
          opError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (user) => {
        const prev = this.state.currentUser;
        if (!user || prev?.uid !== uid || isOlderSnapshot(prev, user)) return {};
        return { currentUser: user };
      }
    );

    if (this._requestCounters.get(opKey) !== expectedSeq) {
      return { user: null, error: null };
    }
    if (updated) {
      const active = this.state.currentUser;
      if (!active || active.uid !== uid || isOlderSnapshot(active, updated)) {
        return { user: null, error: null };
      }
      return { user: updated, error: null };
    }
    return { user: null, error: opError ?? '' };
  };
}
