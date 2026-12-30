import { defaultDb, defaultFirestoreAdapter } from '../firestoreAdapter.js';
import { PREFERENCE_FIELDS, User } from '../../models/User.js';
import { filterAndRankByQuery } from '../../utils/media/search.js';

const USERS_COLLECTION = 'users';

const USER_ALLOWED_FIELDS = [
  'email',
  'username',
  'photoURL',
  'language',
  ...PREFERENCE_FIELDS
];

/**
 * UserBackend
 * Ambito: Gestione del profilo utente e persistenza remota su Cloud Firestore (`users` collection).
 */
export class UserBackend {
  /**
   * @param {import('firebase/firestore').Firestore|null} [db]
   * @param {Object} [adapter]
   */
  constructor(db = defaultDb, adapter = defaultFirestoreAdapter) {
    this.db = db;
    this.adapter = adapter;
  }

  /**
   * Recupera un utente da Firestore tramite UID
   * @param {string} uid
   * @returns {Promise<User|null>}
   */
  async getUserById(uid) {
    if (!uid) throw new Error('uid is required');
    const raw = await this.adapter.getDocument(this.db, USERS_COLLECTION, uid);
    return raw ? new User({ ...raw, uid: raw.uid || raw.id || uid }) : null;
  }

  /**
   * Recupera gli utenti il cui username inizia con la stringa fornita
   * @param {string} query
   * @returns {Promise<Array<User>>}
   */
  async getUsersByUsername(query) {
    const trimmed = (query || '').trim();
    if (!trimmed) return [];

    const raws = await this.adapter.getCollection(this.db, USERS_COLLECTION);
    return filterAndRankByQuery(
      raws,
      trimmed,
      (raw) => [raw.username],
      (raw) => raw.uid || raw.id
    ).map((raw) => new User({ ...raw, uid: raw.uid || raw.id }));
  }

  /**
   * Verifica se un username è disponibile
   * @param {string} username
   * @param {string|null} [excludeUid=null]
   * @returns {Promise<boolean>}
   */
  async isUsernameAvailable(username, excludeUid = null) {
    const trimmed = (username || '').trim();
    if (trimmed.length < 3) return false;

    const matches = await this.adapter.queryByField(this.db, USERS_COLLECTION, 'username', trimmed);
    return !matches.some((match) => (match.uid || match.id) !== excludeUid);
  }

  /**
   * Inserisce o aggiorna atomicamente un utente su Firestore in fase di login/registrazione
   * @param {Object} userInput
   * @param {string|null} [username=null]
   * @returns {Promise<User>}
   */
  async upsertUser(userInput, username = null) {
    const uid = userInput?.uid;
    if (!uid) throw new Error('user.uid is required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const existing = await tx.getDocument(USERS_COLLECTION, uid);
      const nowIso = new Date().toISOString();
      const nowServer = this.adapter.timestamp();

      if (!existing) {
        const newUser = new User({
          ...userInput,
          uid,
          username: username ?? userInput.username,
          createdAt: nowIso,
          updatedAt: nowIso
        });

        tx.setDocument(USERS_COLLECTION, uid, {
          ...newUser,
          createdAt: nowServer,
          updatedAt: nowServer
        });

        return newUser;
      }

      const updates = { updatedAt: nowServer };
      const trimmedUsername = typeof username === 'string' ? username.trim() : '';
      if (trimmedUsername) updates.username = trimmedUsername;
      if (userInput.photoURL) updates.photoURL = userInput.photoURL;
      if (userInput.email && !existing.email) updates.email = userInput.email;
      if (userInput.language && !existing.language) updates.language = userInput.language;

      tx.setDocument(USERS_COLLECTION, uid, updates, { merge: true });
      return new User({ ...existing, ...updates, uid, updatedAt: nowIso });
    });
  }

  /**
   * Aggiorna atomicamente gli attributi consentiti dell'utente su Firestore
   * @param {string} uid
   * @param {Object} [updates={}]
   * @returns {Promise<User>}
   */
  async updateUser(uid, updates = {}) {
    if (!uid) throw new Error('uid is required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const existing = await tx.getDocument(USERS_COLLECTION, uid);
      if (!existing) throw new Error('User profile not found');

      const nowIso = new Date().toISOString();
      const nowServer = this.adapter.timestamp();

      const updatedUser = new User({
        ...existing,
        ...updates,
        uid,
        createdAt: existing.createdAt || nowIso,
        updatedAt: nowIso
      });

      /** @type {Record<string, any>} */
      const payload = { uid, updatedAt: nowServer };
      for (const field of USER_ALLOWED_FIELDS) {
        if (updates[field] !== undefined) {
          payload[field] = updatedUser[field];
        }
      }

      tx.setDocument(USERS_COLLECTION, uid, payload, { merge: true });
      return updatedUser;
    });
  }

  /**
   * Aggiunge o rimuove atomicamente un riferimento media da una lista di preferenze utente.
   * @param {string} uid
   * @param {'watchlist'|'favorites'|'watched'} listName
   * @param {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }} target
   * @param {boolean} isAdded
   * @returns {Promise<User>}
   */
  async updatePreference(uid, listName, target, isAdded) {
    if (!uid) throw new Error('uid is required');
    if (!PREFERENCE_FIELDS.includes(listName)) {
      throw new Error(`Unknown preference list "${listName}"`);
    }
    if (!target?.targetKey) {
      throw new Error('target reference is required');
    }

    return this.adapter.runTransaction(this.db, async (tx) => {
      const existing = await tx.getDocument(USERS_COLLECTION, uid);
      if (!existing) throw new Error('User profile not found');

      const nowIso = new Date().toISOString();
      const nowServer = this.adapter.timestamp();

      const currentList = Array.isArray(existing[listName]) ? existing[listName] : [];
      const filtered = currentList.filter((entry) => entry.targetKey !== target.targetKey);
      const nextList = isAdded ? [...filtered, target] : filtered;

      const updatedUser = new User({
        ...existing,
        uid,
        [listName]: nextList,
        createdAt: existing.createdAt || nowIso,
        updatedAt: nowIso
      });

      tx.setDocument(
        USERS_COLLECTION,
        uid,
        { uid, [listName]: nextList, updatedAt: nowServer },
        { merge: true }
      );
      return updatedUser;
    });
  }

  /**
   * Elimina il profilo utente da Firestore
   * @param {string} uid
   * @returns {Promise<void>}
   */
  async deleteUserById(uid) {
    if (!uid) throw new Error('uid is required');
    await this.adapter.deleteDocument(this.db, USERS_COLLECTION, uid);
  }
}

export const userBackend = new UserBackend();
