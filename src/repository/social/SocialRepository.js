import { BaseRepository, STORES } from '../base/BaseRepository.js';
import { socialBackend as defaultSocialBackend } from '../../backend/social/SocialBackend.js';
import { userBackend as defaultUserBackend } from '../../backend/user/UserBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';

const SESSION_USER_KEY = 'session:current_user';
const userKey = (uid) => `user:${uid}`;

/**
 * SocialRepository
 * Gestisce la rete sociale e la ricerca utenti esclusivamente online su Cloud Firestore,
 * propagando eventuali errori remoti senza fallback o caching locale di altri utenti.
 */
export class SocialRepository extends BaseRepository {
  /**
   * @param {import('../../backend/social/SocialBackend.js').SocialBackend} [backend]
   * @param {import('../../backend/user/UserBackend.js').UserBackend} [userBackend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(backend = defaultSocialBackend, userBackend = defaultUserBackend, storage = defaultStorage) {
    super(storage);
    this.backend = backend;
    this.userBackend = userBackend;
  }

  /**
   * Esegue un'operazione social esclusivamente su Firestore propagando gli errori remoti
   * @template T
   * @param {string} operation
   * @param {string} action
   * @param {() => Promise<T>} fn
   * @returns {Promise<T>}
   */
  async _runOnline(operation, action, fn) {
    this._requireOnline(action);
    try {
      return await fn();
    } catch (error) {
      console.warn(`[SocialRepository] Remote Firestore error (${operation}):`, error);
      throw error;
    }
  }

  /**
   * Mantiene allineata la lista amici sul record locale dell'utente corrente (best-effort),
   * senza salvare altri utenti o richieste di amicizia in IndexedDB.
   * @param {string|null|undefined} uid
   * @param {Array<string>} friends
   * @returns {Promise<void>}
   */
  async _syncLocalSelfFriends(uid, friends) {
    if (!uid || !this.storage) return;

    await this._cacheBestEffort(`friends:${uid}`, () => Promise.all(
      [userKey(uid), SESSION_USER_KEY].map(async (key) => {
        const record = await this.storage.get(STORES.USERS, key);
        if (!record?.data || (key === SESSION_USER_KEY && record.uid !== uid)) return;
        await this.storage.put(STORES.USERS, { ...record, data: { ...record.data, friends } });
      })
    ));
  }

  /**
   * Invia una richiesta di amicizia (richiede connettività)
   * @param {string} fromUid
   * @param {string} toUid
   * @returns {Promise<import('../../models/FriendRequest.js').FriendRequest>}
   */
  sendFriendRequest(fromUid, toUid) {
    return this._runOnline(
      `friend_requests:send:${fromUid}->${toUid}`,
      'inviare richieste di amicizia',
      () => this.backend.sendFriendRequest(fromUid, toUid)
    );
  }

  /**
   * Richieste di amicizia in entrata (online-only su Firestore)
   * @param {string} uid
   * @returns {Promise<Array<import('../../models/FriendRequest.js').FriendRequest>>}
   */
  async getIncomingFriendRequests(uid) {
    if (!uid) throw new Error('uid is required');
    return this._runOnline(
      `friend_requests:incoming:${uid}`,
      'caricare le richieste di amicizia ricevute',
      () => this.backend.getIncomingFriendRequests(uid)
    );
  }

  /**
   * Richieste di amicizia in uscita (online-only su Firestore)
   * @param {string} uid
   * @returns {Promise<Array<import('../../models/FriendRequest.js').FriendRequest>>}
   */
  async getOutgoingFriendRequests(uid) {
    if (!uid) throw new Error('uid is required');
    return this._runOnline(
      `friend_requests:outgoing:${uid}`,
      'caricare le richieste di amicizia inviate',
      () => this.backend.getOutgoingFriendRequests(uid)
    );
  }

  /**
   * Accetta una richiesta di amicizia (richiede connettività)
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<import('../../backend/social/SocialBackend.js').AcceptedFriendRequest>}
   */
  acceptFriendRequest(requestId, actingUid) {
    return this._runOnline(
      `friend_requests:accept:${requestId}`,
      'accettare richieste di amicizia',
      async () => {
        const result = await this.backend.acceptFriendRequest(requestId, actingUid);
        await this._syncLocalSelfFriends(result.recipientUid, result.recipientFriends);
        return result;
      }
    );
  }

  /**
   * Rifiuta o annulla una richiesta di amicizia (richiede connettività)
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<void>}
   */
  rejectFriendRequest(requestId, actingUid) {
    return this._runOnline(
      `friend_requests:reject:${requestId}`,
      'rifiutare richieste di amicizia',
      () => this.backend.rejectFriendRequest(requestId, actingUid)
    );
  }

  /**
   * Rimuove un'amicizia esistente da entrambi gli utenti
   * @param {string} uid
   * @param {string|Object} friendOrUid
   * @returns {Promise<Array<string>>}
   */
  removeFriend(uid, friendOrUid) {
    return this._runOnline(
      `friends:remove:${uid}`,
      'rimuovere amici',
      async () => {
        const updatedFriends = await this.backend.removeFriendship(uid, friendOrUid);
        await this._syncLocalSelfFriends(uid, updatedFriends);
        return updatedFriends;
      }
    );
  }

  /**
   * Risolve gli UID degli amici nei rispettivi profili User completi da Firestore
   * @param {string} uid
   * @returns {Promise<Array<import('../../models/User.js').User>>}
   */
  async getFriendsProfiles(uid) {
    if (!uid) throw new Error('uid is required');
    return this._runOnline(
      `friends_profiles:${uid}`,
      'caricare la lista amici',
      async () => {
        const remoteUser = await this.userBackend.getUserById(uid);
        const friendsUids = remoteUser?.friends || [];
        if (friendsUids.length === 0) return [];

        const settled = await Promise.allSettled(
          friendsUids.map((friendUid) => this.userBackend.getUserById(friendUid))
        );

        const profiles = settled.flatMap((result) => (result.status === 'fulfilled' && result.value ? [result.value] : []));
        if (profiles.length === 0) {
          const firstFailure = settled.find((result) => result.status === 'rejected');
          if (firstFailure) throw firstFailure.reason;
        }
        return profiles;
      }
    );
  }

  /**
   * Cerca utenti su Firestore escludendo l'utente corrente (online-only)
   * @param {string} query
   * @param {Object} [options={}]
   * @param {string|null} [options.excludeUid=null]
   * @returns {Promise<Array<import('../../models/User.js').User>>}
   */
  async searchUsersByUsername(query, { excludeUid = null } = {}) {
    const trimmed = (query || '').trim();
    if (!trimmed) return [];

    return this._runOnline(
      `search_users:${trimmed.toLowerCase()}`,
      'cercare gli utenti',
      async () => {
        const matches = await this.userBackend.getUsersByUsername(trimmed);
        return (matches || []).filter((u) => u?.uid && (!excludeUid || u.uid !== excludeUid));
      }
    );
  }
}

export const socialRepository = new SocialRepository();
