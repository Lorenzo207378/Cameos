import { BaseViewModel } from '../base/BaseViewModel.js';
import { socialRepository as defaultSocialRepository } from '../../repository/social/SocialRepository.js';
import { extractFriendUid } from '../../models/utils/modelUtils.js';

/**
 * @typedef {Object} SocialViewModelState
 * @property {string|null} activeUid - UID dell'ultimo caricamento riuscito
 * @property {Array<import('../../models/FriendRequest.js').FriendRequest>} incomingRequests
 * @property {Array<import('../../models/FriendRequest.js').FriendRequest>} outgoingRequests
 * @property {Array<import('../../models/User.js').User>} friendsProfiles
 * @property {Array<import('../../models/User.js').User>} searchResults
 * @property {boolean} isSearching
 * @property {string|null} searchError
 * @property {string} searchQuery
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

const EMPTY_SOCIAL_STATE = Object.freeze({
  activeUid: null,
  incomingRequests: [],
  outgoingRequests: [],
  friendsProfiles: [],
  searchResults: [],
  isSearching: false,
  searchError: null,
  searchQuery: ''
});

/**
 * SocialViewModel
 * ViewModel MVVM per la gestione della rete sociale: richieste di amicizia, profili amici e ricerca utenti.
 */
export class SocialViewModel extends BaseViewModel {
  /** @type {import('../../repository/social/SocialRepository.js').SocialRepository} */
  repository;

  /**
   * @param {import('../../repository/social/SocialRepository.js').SocialRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultSocialRepository, options = {}) {
    super({ ...EMPTY_SOCIAL_STATE }, options);
    this.repository = repository;
    this._uid = null;
    this._searchSeq = 0;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {SocialViewModelState}
   */
  get state() {
    return /** @type {SocialViewModelState} */ (super.state);
  }

  /**
   * Carica tutte le informazioni sociali dell'utente (richieste in entrata/uscita e profili amici).
   * Passare `uid` vuoto azzera lo stato e invalida le operazioni in corso.
   * @param {string|null|undefined} uid
   * @returns {Promise<{ incomingRequests: Array<any>, outgoingRequests: Array<any>, friendsProfiles: Array<any> }|null>}
   */
  loadSocialData = (uid) => {
    if (!uid || uid !== this._uid) {
      this._uid = uid || null;
      this._searchSeq += 1;
      for (const key of this._pendingOperations) {
        this._requestCounters.set(key, (this._requestCounters.get(key) || 0) + 1);
      }
      this._pendingOperations.clear();
      this.setState({ ...EMPTY_SOCIAL_STATE, loading: false, error: null });
    }
    if (!uid || this.state.loading) return Promise.resolve(null);
    this.setState({ activeUid: null });

    return this.runAsync(
      'loadSocialData',
      async () => {
        const [incomingRequests, outgoingRequests, friendsProfiles] = await Promise.all([
          this.repository.getIncomingFriendRequests(uid),
          this.repository.getOutgoingFriendRequests(uid),
          this.repository.getFriendsProfiles(uid)
        ]);
        return { incomingRequests, outgoingRequests, friendsProfiles };
      },
      (data) => ({ ...data, activeUid: uid })
    );
  };

  /**
   * Invia una richiesta di amicizia (bloccata durante il caricamento iniziale della sezione).
   * @param {string} fromUid
   * @param {string} toUid
   * @returns {Promise<import('../../models/FriendRequest.js').FriendRequest|null>}
   */
  sendFriendRequest = (fromUid, toUid) => {
    if (this._pendingOperations.has('loadSocialData')) return Promise.resolve(null);
    return this.runAsync(
      `sendFriendRequest:${toUid}`,
      () => this.repository.sendFriendRequest(fromUid, toUid),
      (created) => ({
        outgoingRequests: [...this.state.outgoingRequests.filter((r) => r.id !== created.id), created]
      })
    );
  };

  /**
   * Accetta una richiesta di amicizia ricevuta e aggiorna la lista profili amici.
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<import('../../backend/social/SocialBackend.js').AcceptedFriendRequest|null>}
   */
  acceptFriendRequest = (requestId, actingUid) => {
    if (this._pendingOperations.has('loadSocialData')) return Promise.resolve(null);
    return this.runAsync(
      `acceptFriendRequest:${requestId}`,
      () => this.repository.acceptFriendRequest(requestId, actingUid),
      ({ senderProfile }) => ({
        friendsProfiles: [...this.state.friendsProfiles, senderProfile],
        incomingRequests: this.state.incomingRequests.filter((r) => r.id !== requestId)
      })
    );
  };

  /**
   * Rifiuta o annulla una richiesta di amicizia.
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<boolean|null>}
   */
  rejectFriendRequest = (requestId, actingUid) => {
    if (this._pendingOperations.has('loadSocialData')) return Promise.resolve(null);
    return this.runAsync(
      `rejectFriendRequest:${requestId}`,
      async () => {
        await this.repository.rejectFriendRequest(requestId, actingUid);
        return true;
      },
      () => ({
        incomingRequests: this.state.incomingRequests.filter((r) => r.id !== requestId),
        outgoingRequests: this.state.outgoingRequests.filter((r) => r.id !== requestId)
      })
    );
  };

  /**
   * Rimuove un amico esistente.
   * @param {string} uid
   * @param {string|Object} friendOrUid
   * @returns {Promise<Array<string>|null>}
   */
  removeFriend = (uid, friendOrUid) => {
    if (this._pendingOperations.has('loadSocialData')) return Promise.resolve(null);
    const targetUid = extractFriendUid(friendOrUid);
    return this.runAsync(
      `removeFriend:${targetUid}`,
      () => this.repository.removeFriend(uid, friendOrUid),
      () => ({
        friendsProfiles: this.state.friendsProfiles.filter((f) => f.uid !== targetUid)
      })
    );
  };

  /**
   * Azzera gli errori globali e di ricerca utenti.
   */
  clearError = () => {
    this.setState({ error: null, searchError: null });
  };

  /**
   * Cerca utenti per username. Una query vuota azzera la ricerca in corso.
   * @param {string} query
   * @param {string|null} [excludeUid=null]
   * @returns {Promise<Array<import('../../models/User.js').User>>}
   */
  searchUsers = async (query, excludeUid = null) => {
    const seq = ++this._searchSeq;
    const trimmed = (query || '').trim();
    if (!trimmed) {
      this.setState({ searchResults: [], isSearching: false, searchError: null, searchQuery: '' });
      return [];
    }

    this.setState({ isSearching: true, searchError: null, searchQuery: trimmed });
    try {
      const results = await this.repository.searchUsersByUsername(trimmed, { excludeUid });
      if (this._searchSeq === seq) {
        this.setState({ searchResults: results, isSearching: false });
      }
      return results;
    } catch (err) {
      if (this._searchSeq === seq) {
        const message = err?.message || String(err);
        this.setState({ searchResults: [], isSearching: false, searchError: message });
      }
      return [];
    }
  };
}
