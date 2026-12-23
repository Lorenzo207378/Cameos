import { BaseViewModel } from '../base/BaseViewModel.js';
import { socialRepository as defaultSocialRepository } from '../../repository/social/SocialRepository.js';
import { FriendRequest } from '../../models/FriendRequest.js';
import { User } from '../../models/User.js';
import { extractFriendUid } from '../../models/utils/modelUtils.js';

/**
 * @typedef {Object} SocialViewModelState
 * @property {Array<any>} incomingRequests
 * @property {Array<any>} outgoingRequests
 * @property {Array<string>} friends
 * @property {Array<import('../../models/User.js').User>} friendsProfiles
 * @property {Array<import('../../models/User.js').User>} searchResults
 * @property {boolean} isSearching
 * @property {string|null} searchError
 * @property {string} searchQuery
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * SocialViewModel
 * ViewModel MVVM per la gestione della rete sociale: richieste di amicizia e profili amici.
 */
export class SocialViewModel extends BaseViewModel {
  /** @type {import('../../repository/social/SocialRepository.js').SocialRepository} */
  repository;

  /**
   * @param {import('../../repository/social/SocialRepository.js').SocialRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultSocialRepository, options = {}) {
    super(
      {
        incomingRequests: [],
        outgoingRequests: [],
        friends: [],
        friendsProfiles: [],
        searchResults: [],
        isSearching: false,
        searchError: null,
        searchQuery: ''
      },
      options
    );
    this.repository = repository;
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
   * Carica tutte le informazioni sociali dell'utente (richieste in entrata/uscita e profili amici)
   * @param {string} uid
   * @returns {Promise<Object|null>}
   */
  loadSocialData = (uid) => {
    if (!uid) {
      this.setState({
        incomingRequests: [],
        outgoingRequests: [],
        friends: [],
        friendsProfiles: []
      });
      return Promise.resolve({ incomingRequests: [], outgoingRequests: [], friendsProfiles: [] });
    }

    return this.runAsync(
      'loadSocialData',
      async () => {
        const [incomingRequests, outgoingRequests, friendsProfiles] = await Promise.all([
          this.repository.getIncomingFriendRequests(uid),
          this.repository.getOutgoingFriendRequests(uid),
          typeof this.repository.getFriendsProfiles === 'function'
            ? this.repository.getFriendsProfiles(uid)
            : Promise.resolve([])
        ]);
        const safeProfiles = Array.isArray(friendsProfiles) ? friendsProfiles : [];
        return {
          incomingRequests: Array.isArray(incomingRequests) ? incomingRequests : [],
          outgoingRequests: Array.isArray(outgoingRequests) ? outgoingRequests : [],
          friendsProfiles: safeProfiles,
          friends: safeProfiles.map((f) => f.uid).filter(Boolean)
        };
      },
      (data) => data
    );
  };

  /**
   * Invia una richiesta di amicizia
   * @param {string} fromUid
   * @param {string} toUid
   * @param {Object} [metadata={}]
   * @returns {Promise<Object|null>}
   */
  sendFriendRequest = (fromUid, toUid, metadata = {}) => {
    const optimisticId = FriendRequest.buildId(fromUid, toUid);
    const optimisticRequest = new FriendRequest({
      id: optimisticId,
      fromUid,
      fromUsername: metadata.fromUsername || null,
      fromPhotoURL: metadata.fromPhotoURL || null,
      toUid,
      toUsername: metadata.toUsername || null,
      toPhotoURL: metadata.toPhotoURL || null
    });

    this.setState({
      outgoingRequests: [
        ...this.state.outgoingRequests.filter((request) => request.id !== optimisticId),
        optimisticRequest
      ]
    });

    const operation = this.runAsync(
      'sendFriendRequest',
      () => this.repository.sendFriendRequest(fromUid, toUid, metadata),
      (created) => {
        if (created && 'accepted' in created && created.accepted) {
          const senderData = created.senderProfile;
          const nextProfiles = senderData?.uid && !this.state.friendsProfiles.some((f) => f.uid === senderData.uid)
            ? [...this.state.friendsProfiles, senderData instanceof User ? senderData : new User(senderData)]
            : this.state.friendsProfiles;
          return {
            friends: created.recipientFriends || this.state.friends,
            friendsProfiles: nextProfiles,
            incomingRequests: this.state.incomingRequests.filter((r) => r.id !== created.requestId),
            outgoingRequests: this.state.outgoingRequests.filter((r) => r.toUid !== toUid)
          };
        }

        return {
          outgoingRequests: [...this.state.outgoingRequests.filter((r) => r.id !== created.id), created]
        };
      }
    );

    return operation.then((created) => {
      if (!created) {
        this.setState({
          outgoingRequests: this.state.outgoingRequests.filter((request) => request.id !== optimisticId)
        });
      }
      return created;
    });
  };

  /**
   * Accetta una richiesta di amicizia ricevuta e aggiorna la lista profili amici
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<Object|null>}
   */
  acceptFriendRequest = (requestId, actingUid) => {
    const acceptedReq = this.state.incomingRequests.find((r) => r.id === requestId);
    let refreshedProfiles = null;
    return this.runAsync(
      'acceptFriendRequest',
      async () => {
        const res = await this.repository.acceptFriendRequest(requestId, actingUid);
        const senderData = res?.senderProfile;
        if (!senderData && !acceptedReq?.fromUid && actingUid && typeof this.repository.getFriendsProfiles === 'function') {
          try {
            refreshedProfiles = await this.repository.getFriendsProfiles(actingUid);
          } catch {
            refreshedProfiles = null;
          }
        }
        return res;
      },
      (res) => {
        const senderData = res?.senderProfile || (acceptedReq?.fromUid
          ? new User({
              uid: acceptedReq.fromUid,
              username: acceptedReq.fromUsername || acceptedReq.fromUid,
              photoURL: acceptedReq.fromPhotoURL || null
            })
          : null);
        const nextProfiles = senderData?.uid && !this.state.friendsProfiles.some((f) => f.uid === senderData.uid)
          ? [...this.state.friendsProfiles, senderData instanceof User ? senderData : new User(senderData)]
          : this.state.friendsProfiles;
        return {
          friends: res.recipientFriends || this.state.friends,
          friendsProfiles: Array.isArray(refreshedProfiles) && refreshedProfiles.length > 0 ? refreshedProfiles : nextProfiles,
          incomingRequests: this.state.incomingRequests.filter((r) => r.id !== requestId)
        };
      }
    );
  };

  /**
   * Rifiuta o cancella una richiesta di amicizia
   * @param {string} requestId
   * @param {string} actingUid
   * @returns {Promise<boolean|null>}
   */
  rejectFriendRequest = (requestId, actingUid) => {
    const incomingBefore = this.state.incomingRequests;
    const outgoingBefore = this.state.outgoingRequests;
    this.setState({
      incomingRequests: incomingBefore.filter((request) => request.id !== requestId),
      outgoingRequests: outgoingBefore.filter((request) => request.id !== requestId)
    });

    const operation = this.runAsync(
      'rejectFriendRequest',
      async () => {
        await this.repository.rejectFriendRequest(requestId, actingUid);
        return true;
      },
      () => ({
        incomingRequests: this.state.incomingRequests.filter((r) => r.id !== requestId),
        outgoingRequests: this.state.outgoingRequests.filter((r) => r.id !== requestId)
      })
    );

    return operation.then((rejected) => {
      if (!rejected) {
        this.setState({
          incomingRequests: incomingBefore,
          outgoingRequests: outgoingBefore
        });
      }
      return rejected;
    });
  };

  /**
   * Rimuove un amico esistente
   * @param {string} uid
   * @param {string|Object} friendOrUid
   * @returns {Promise<Array<string>|null>}
   */
  removeFriend = (uid, friendOrUid) => {
    const targetUid = extractFriendUid(friendOrUid);
    const friendsBefore = this.state.friendsProfiles;
    this.setState({
      friendsProfiles: friendsBefore.filter((friend) => friend.uid !== targetUid),
      friends: this.state.friends.filter((friendUid) => friendUid !== targetUid)
    });

    const operation = this.runAsync(
      'removeFriend',
      () => this.repository.removeFriend(uid, friendOrUid),
      (updatedFriends) => ({
        friends: updatedFriends,
        friendsProfiles: this.state.friendsProfiles.filter((f) => f.uid !== targetUid)
      })
    );

    return operation.then((updatedFriends) => {
      if (!updatedFriends) {
        this.setState({
          friends: friendsBefore.map((friend) => friend.uid).filter(Boolean),
          friendsProfiles: friendsBefore
        });
      }
      return updatedFriends;
    });
  };

  /**
   * Risolve e carica i profili User completi degli amici
   * @param {string} uid
   * @returns {Promise<Array<Object>|null>}
   */
  loadFriendsProfiles = (uid) => {
    return this.runAsync(
      'loadFriendsProfiles',
      () => this.repository.getFriendsProfiles(uid),
      (friendsProfiles) => ({ friendsProfiles: Array.isArray(friendsProfiles) ? friendsProfiles : [] })
    );
  };

  /**
   * Azzera gli errori globali e di ricerca utenti
   * @override
   */
  clearError = () => {
    if (this.state.error !== null || this.state.searchError !== null) {
      this.setState({ error: null, searchError: null });
    }
  };

  /**
   * Azzera risultati e stato di ricerca utenti
   */
  clearSearch = () => {
    this._searchSeq += 1;
    this.setState({ searchResults: [], isSearching: false, searchError: null, searchQuery: '' });
  };

  /**
   * Cerca utenti registrati per prefisso username senza bloccare il loading globale della pagina
   * @param {string} query
   * @param {string|null} [excludeUid=null]
   * @returns {Promise<Array<import('../../models/User.js').User>>}
   */
  searchUsers = async (query, excludeUid = null) => {
    const trimmed = (query || '').trim();
    const seq = ++this._searchSeq;
    if (!trimmed) {
      this.setState({ searchResults: [], isSearching: false, searchError: null, searchQuery: '' });
      return [];
    }

    this.setState({ isSearching: true, error: null, searchError: null, searchQuery: trimmed });
    try {
      const results = await this.repository.searchUsersByUsername(trimmed, { excludeUid });
      if (this._searchSeq !== seq) return results;
      const safeResults = Array.isArray(results) ? results : [];
      this.setState({ searchResults: safeResults, isSearching: false, searchError: null });
      return safeResults;
    } catch (err) {
      if (this._searchSeq === seq) {
        const message = err?.message || String(err);
        this.setState({ searchResults: [], isSearching: false, error: message, searchError: message });
      }
      return [];
    }
  };
}
