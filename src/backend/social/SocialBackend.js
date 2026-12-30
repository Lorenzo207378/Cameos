import { defaultDb, defaultFirestoreAdapter } from '../firestoreAdapter.js';
import { FriendRequest } from '../../models/FriendRequest.js';
import { User } from '../../models/User.js';
import { uniqueStrings } from '../../utils/formatters/itemFormatters.js';

const FRIEND_REQUESTS_COLLECTION = 'friend_requests';
const USERS_COLLECTION = 'users';

function buildFriendRequestId(fromUid, toUid) {
  return `${String(fromUid).trim()}_${String(toUid).trim()}`;
}

/**
 * @typedef {Object} AcceptedFriendRequest
 * @property {string} recipientUid
 * @property {string} senderUid
 * @property {Array<string>} recipientFriends
 * @property {Array<string>} senderFriends
 * @property {User} senderProfile
 */

/**
 * SocialBackend
 * Ambito: Gestione remota delle relazioni sociali (richieste di amicizia e lista amici) su Cloud Firestore.
 */
export class SocialBackend {
  /**
   * @param {import('firebase/firestore').Firestore|null} [db]
   * @param {Object} [adapter]
   */
  constructor(db = defaultDb, adapter = defaultFirestoreAdapter) {
    this.db = db;
    this.adapter = adapter;
  }

  /**
   * Recupera e ordina dalla più recente le richieste di amicizia pendenti che corrispondono a un campo Firestore.
   * @param {string} field
   * @param {string} uid
   * @returns {Promise<Array<FriendRequest>>}
   */
  async _queryRequests(field, uid) {
    if (!uid) throw new Error('uid is required');
    const docs = await this.adapter.queryByField(this.db, FRIEND_REQUESTS_COLLECTION, field, uid);
    return docs
      .map((data) => new FriendRequest(data))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  /**
   * Richieste di amicizia pendenti ricevute da un utente (toUid == uid)
   * @param {string} uid
   * @returns {Promise<Array<FriendRequest>>}
   */
  getIncomingFriendRequests(uid) {
    return this._queryRequests('toUid', uid);
  }

  /**
   * Richieste di amicizia pendenti inviate da un utente (fromUid == uid)
   * @param {string} uid
   * @returns {Promise<Array<FriendRequest>>}
   */
  getOutgoingFriendRequests(uid) {
    return this._queryRequests('fromUid', uid);
  }

  /**
   * Invia una richiesta di amicizia pendente da un utente all'altro.
   * Rifiuta richieste duplicate, incrociate o tra utenti già amici o inesistenti.
   * @param {string} fromUid
   * @param {string} toUid
   * @returns {Promise<FriendRequest>}
   */
  async sendFriendRequest(fromUid, toUid) {
    const from = String(fromUid || '').trim();
    const to = String(toUid || '').trim();
    if (!from || !to) throw new Error('fromUid and toUid are required');
    if (from === to) throw new Error('Cannot send a friend request to yourself');

    const requestId = buildFriendRequestId(from, to);
    const reverseRequestId = buildFriendRequestId(to, from);

    return this.adapter.runTransaction(this.db, async (tx) => {
      const [senderDoc, recipientDoc, directRequest, reverseRequest] = await Promise.all([
        tx.getDocument(USERS_COLLECTION, from),
        tx.getDocument(USERS_COLLECTION, to),
        tx.getDocument(FRIEND_REQUESTS_COLLECTION, requestId),
        tx.getDocument(FRIEND_REQUESTS_COLLECTION, reverseRequestId)
      ]);

      if (!senderDoc || !recipientDoc) {
        throw new Error('User profile not found');
      }
      if ((senderDoc.friends || []).includes(to) || (recipientDoc.friends || []).includes(from)) {
        throw new Error('Users are already friends');
      }
      if (directRequest) {
        throw new Error(
          directRequest.fromUid === from && directRequest.toUid === to
            ? 'Friend request already pending for this user'
            : 'Friend request ID collision detected'
        );
      }
      if (reverseRequest && reverseRequest.fromUid === to && reverseRequest.toUid === from) {
        throw new Error('Incoming friend request already pending from this user');
      }

      const request = new FriendRequest({
        id: requestId,
        fromUid: from,
        fromUsername: senderDoc.username || null,
        fromPhotoURL: senderDoc.photoURL || null,
        toUid: to,
        toUsername: recipientDoc.username || null,
        toPhotoURL: recipientDoc.photoURL || null
      });

      tx.setDocument(FRIEND_REQUESTS_COLLECTION, request.id, { ...request });
      return request;
    });
  }

  /**
   * Accetta atomicamente una richiesta di amicizia pendente.
   * Aggiunge reciprocamente gli UID nella lista friends dei due utenti ed elimina il documento pending.
   * @param {string} requestId
   * @param {string} actingUid - UID dell'utente che accetta (deve essere il destinatario)
   * @returns {Promise<AcceptedFriendRequest>}
   */
  async acceptFriendRequest(requestId, actingUid) {
    if (!requestId) throw new Error('requestId is required');
    if (!actingUid) throw new Error('actingUid is required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const raw = await tx.getDocument(FRIEND_REQUESTS_COLLECTION, requestId);
      if (!raw) throw new Error(`Friend request "${requestId}" not found`);

      const request = new FriendRequest(raw);
      if (request.toUid !== actingUid) {
        throw new Error('Only the recipient can accept a friend request');
      }

      const [senderDoc, recipientDoc] = await Promise.all([
        tx.getDocument(USERS_COLLECTION, request.fromUid),
        tx.getDocument(USERS_COLLECTION, request.toUid)
      ]);
      if (!senderDoc || !recipientDoc) {
        throw new Error('User profile not found');
      }

      const senderFriends = uniqueStrings([...(senderDoc.friends || []), request.toUid]);
      const recipientFriends = uniqueStrings([...(recipientDoc.friends || []), request.fromUid]);
      const updatedAt = this.adapter.timestamp();

      tx.setDocument(USERS_COLLECTION, request.fromUid, { friends: senderFriends, updatedAt }, { merge: true });
      tx.setDocument(USERS_COLLECTION, request.toUid, { friends: recipientFriends, updatedAt }, { merge: true });
      tx.deleteDocument(FRIEND_REQUESTS_COLLECTION, request.id);

      return {
        recipientUid: request.toUid,
        senderUid: request.fromUid,
        recipientFriends,
        senderFriends,
        senderProfile: new User({
          uid: request.fromUid,
          username: senderDoc.username || request.fromUsername || request.fromUid,
          email: senderDoc.email || null,
          photoURL: senderDoc.photoURL || request.fromPhotoURL || null,
          friends: senderFriends
        })
      };
    });
  }

  /**
   * Rifiuta o annulla atomicamente una richiesta di amicizia pendente eliminandola.
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<void>}
   */
  async rejectFriendRequest(requestId, actingUid) {
    if (!requestId) throw new Error('requestId is required');
    if (!actingUid) throw new Error('actingUid is required');

    await this.adapter.runTransaction(this.db, async (tx) => {
      const raw = await tx.getDocument(FRIEND_REQUESTS_COLLECTION, requestId);
      if (!raw) return;

      const request = new FriendRequest(raw);
      if (actingUid !== request.toUid && actingUid !== request.fromUid) {
        throw new Error('Only sender or recipient can discard a friend request');
      }

      tx.deleteDocument(FRIEND_REQUESTS_COLLECTION, request.id);
    });
  }

  /**
   * Rimuove atomicamente un'amicizia esistente da entrambi gli utenti esistenti.
   * @param {string} uid
   * @param {string} friendUid
   * @returns {Promise<Array<string>>} Nuova lista amici di `uid`
   */
  async removeFriendship(uid, friendUid) {
    const normalizedFriendUid = String(friendUid || '').trim();
    if (!uid || !normalizedFriendUid) throw new Error('uid and friendUid are required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const [userDoc, friendDoc] = await Promise.all([
        tx.getDocument(USERS_COLLECTION, uid),
        tx.getDocument(USERS_COLLECTION, normalizedFriendUid)
      ]);

      /** @type {string[]} */
      const updatedUserFriends = (userDoc?.friends || []).filter((id) => id !== normalizedFriendUid);
      const updatedFriendFriends = (friendDoc?.friends || []).filter((id) => id !== uid);
      const updatedAt = this.adapter.timestamp();

      if (userDoc) {
        tx.setDocument(USERS_COLLECTION, uid, { friends: updatedUserFriends, updatedAt }, { merge: true });
      }
      if (friendDoc) {
        tx.setDocument(USERS_COLLECTION, normalizedFriendUid, { friends: updatedFriendFriends, updatedAt }, { merge: true });
      }

      return updatedUserFriends;
    });
  }
}

export const socialBackend = new SocialBackend();
