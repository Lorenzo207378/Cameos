import { BaseRepository, STORES } from '../BaseRepository.js';
import { userBackend as defaultUserBackend } from '../../backend/user/UserBackend.js';
import { reviewRepository as defaultReviewRepository } from '../reviews/ReviewRepository.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { User } from '../../models/User.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';

const SESSION_USER_KEY = 'session:current_user';
const PREFERENCE_FIELDS = ['watchlist', 'favorites', 'watched'];

const userKey = (uid) => `user:${uid}`;
const userRecord = (user) => ({ cacheKey: userKey(user.uid), uid: user.uid, username: user.username, data: { ...user } });

/**
 * UserRepository
 * Gestisce il profilo utente (scritture online-only su Firestore + cache locale IndexedDB),
 * la sessione offline in lettura e le preferenze personali (watchlist, favorites, watched).
 */
export class UserRepository extends BaseRepository {
  /**
   * @param {import('../../backend/user/UserBackend.js').UserBackend} [backend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   * @param {Object} [dependencies={}]
   */
  constructor(
    backend = defaultUserBackend,
    storage = defaultStorage,
    { reviewRepository = defaultReviewRepository } = {}
  ) {
    super(storage);
    this.backend = backend;
    this.reviewRepository = reviewRepository;
    this._writeEpoch = 0;
  }

  /**
   * Verifica la presenza di connettività prima di eseguire scritture utente online-only.
   * @param {string} action
   */
  _requireOnline(action) {
    if (!this.isOnline()) {
      throw new Error(`Connettività assente: impossibile ${action} offline`);
    }
  }

  /**
   * Rimuove da IndexedDB profilo ed eventuale sessione attiva per `uid`.
   * @param {string} uid
   * @returns {Promise<void>}
   */
  async _clearLocalUser(uid) {
    await this.storage.delete(STORES.USERS, userKey(uid));
    const session = await this.storage.get(STORES.USERS, SESSION_USER_KEY);
    if (session?.uid === uid) await this.clearSessionUser();
  }

  /**
   * Salva `record` nella chiave di sessione se non già appartenente a `uid` (best-effort).
   * @param {string} uid
   * @param {Object|null} [fallbackRecord=null]
   * @returns {Promise<void>}
   */
  async _ensureSessionMirror(uid, fallbackRecord = null) {
    try {
      const session = await this.storage.get(STORES.USERS, SESSION_USER_KEY);
      if (session?.uid === uid) return;
      const record = (await this.storage.get(STORES.USERS, userKey(uid))) || fallbackRecord;
      if (record) await this.storage.put(STORES.USERS, { ...record, cacheKey: SESSION_USER_KEY });
    } catch {
      // Mirror sessione best-effort
    }
  }

  /**
   * Salva l'utente in IndexedDB e aggiorna la sessione attiva se richiesto o già appartenente a `uid`.
   * @param {User|Object} user
   * @param {Object} [options={}]
   * @param {boolean} [options.isSessionUser=false]
   * @returns {Promise<User>}
   */
  async saveUserLocal(user, { isSessionUser = false } = {}) {
    const instance = user instanceof User ? user : new User(user);
    if (!instance.uid) throw new Error('User.uid is required for local persistence');

    const record = userRecord(instance);
    await this.storage.put(STORES.USERS, record);

    const session = await this.storage.get(STORES.USERS, SESSION_USER_KEY);
    if (isSessionUser || session?.uid === instance.uid) {
      await this.storage.put(STORES.USERS, { ...record, cacheKey: SESSION_USER_KEY });
    }

    return instance;
  }

  /**
   * Aggiorna la cache locale in modalità best-effort dopo un commit remoto riuscito.
   * @param {User|Object} user
   * @param {{ isSessionUser?: boolean }} [options={}]
   * @returns {Promise<User>}
   */
  async _cacheUserBestEffort(user, options = {}) {
    const instance = user instanceof User ? user : new User(user);
    try {
      return await this.saveUserLocal(instance, options);
    } catch (err) {
      console.warn(`[UserRepository] Impossibile aggiornare la cache locale per ${instance.uid}:`, err);
      return instance;
    }
  }

  /**
   * Recupera il profilo utente (Network-First + IndexedDB Fallback) con deduplicazione in-flight.
   * @param {string} uid
   * @returns {Promise<User|null>}
   */
  getUser(uid) {
    if (!uid) throw new Error('uid is required');

    return this._dedupeRequest(`user:${uid}`, () => {
      const writeEpoch = this._writeEpoch;
      return this.executeWithFallback({
        context: userKey(uid),
        fetchRemote: () => this.backend.getUserById(uid),
        saveLocal: async (freshUser) => {
          if (this._writeEpoch !== writeEpoch) return;
          if (!freshUser) {
            await this._clearLocalUser(uid);
            return;
          }
          await this.saveUserLocal(freshUser);
        },
        getLocal: async () => {
          const cached = await this.storage.get(STORES.USERS, userKey(uid));
          return cached?.data ? new User(cached.data) : null;
        }
      });
    });
  }

  /**
   * Recupera il profilo di un altro utente direttamente da `UserBackend` (solo online).
   * @param {string} uid
   * @returns {Promise<User|null>}
   */
  async getVisitorProfile(uid) {
    if (!uid) throw new Error('uid is required');
    this._requireOnline('visualizzare il profilo utente');
    return this.backend.getUserById(uid);
  }

  /**
   * Registra o aggiorna l'utente in fase di login (solo online) e aggiorna la sessione locale.
   * @param {Object} userInput
   * @param {string|null} [username=null]
   * @returns {Promise<User>}
   */
  async saveUser(userInput, username = null) {
    const uid = userInput?.uid;
    if (!uid) throw new Error('user.uid is required');
    this._requireOnline('salvare il profilo utente');

    const remoteUser = await this.backend.upsertUser(userInput, username);
    this._writeEpoch += 1;
    return this._cacheUserBestEffort(remoteUser, { isSessionUser: true });
  }

  /**
   * Aggiorna gli attributi dell'utente su Firestore (solo online) e aggiorna la cache locale.
   * @param {string} uid
   * @param {Object} [updates={}]
   * @returns {Promise<User>}
   */
  async updateUser(uid, updates = {}) {
    if (!uid) throw new Error('uid is required');
    this._requireOnline('aggiornare il profilo utente');

    const remoteUser = await this.backend.updateUser(uid, updates);
    this._writeEpoch += 1;
    return this._cacheUserBestEffort(remoteUser);
  }

  /**
   * Autologin: ripristina la sessione utente da IndexedDB o la aggiorna da Firestore.
   * @param {string|null} [uid=null]
   * @returns {Promise<User|null>}
   */
  async getSessionUser(uid = null) {
    if (uid) {
      if (this.isOnline()) {
        const user = await this.getUser(uid).catch(() => undefined);
        if (user === null) return null;
        if (user) {
          await this._ensureSessionMirror(uid, userRecord(user));
          return user;
        }
      }

      const local = await this.storage.get(STORES.USERS, userKey(uid));
      if (local?.data) {
        await this._ensureSessionMirror(uid, local);
        return new User(local.data);
      }
    }

    const session = await this.storage.get(STORES.USERS, SESSION_USER_KEY);
    const belongsToRequestedUser = !uid || session?.uid === uid;
    return session?.data && belongsToRequestedUser ? new User(session.data) : null;
  }

  /**
   * Rimuove la sessione utente da IndexedDB al logout.
   * @returns {Promise<void>}
   */
  async clearSessionUser() {
    await this.storage.delete(STORES.USERS, SESSION_USER_KEY);
  }

  /**
   * Verifica se uno username è disponibile su Firestore.
   * @param {string} username
   * @param {string|null} [excludeUid=null]
   * @returns {Promise<boolean>}
   */
  isUsernameAvailable(username, excludeUid = null) {
    return this.backend.isUsernameAvailable(username, excludeUid);
  }

  /**
   * Elimina l'utente sia da Firestore che da IndexedDB (solo online).
   * @param {string} uid
   * @returns {Promise<void>}
   */
  async deleteUser(uid) {
    if (!uid) throw new Error('uid is required');
    this._requireOnline('eliminare l\'account');

    await this.backend.deleteUserById(uid);
    this._writeEpoch += 1;
    await this._clearLocalUser(uid);
  }

  /**
   * Modifica l'appartenenza di un'opera a una lista di preferenze (watchlist, favorites, watched).
   * Solo online: aggiorna Firestore in transazione, poi cache locale e contatori `media_stats`.
   * @param {string} uid
   * @param {'watchlist'|'favorites'|'watched'} listName
   * @param {*} item
   * @param {boolean} isAdded
   * @returns {Promise<User>}
   */
  async changePreference(uid, listName, item, isAdded) {
    if (!uid) throw new Error('uid is required');
    if (!PREFERENCE_FIELDS.includes(listName)) {
      throw new Error(`Unknown preference list "${listName}"`);
    }
    this._requireOnline('modificare le preferenze');

    const target = normalizeMediaReference(item);
    const updatedUser = await this.backend.updatePreference(uid, listName, target, isAdded);
    this._writeEpoch += 1;
    await this._cacheUserBestEffort(updatedUser);
    try {
      await this.reviewRepository.syncMediaPreference(uid, target, listName, isAdded);
    } catch (err) {
      console.warn(`[UserRepository] Sincronizzazione media_stats fallita per ${target.targetKey}:`, err);
    }
    return updatedUser;
  }
}

export const userRepository = new UserRepository();
