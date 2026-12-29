import { BaseViewModel } from '../base/BaseViewModel.js';
import { authRepository as defaultAuthRepository } from '../../repository/auth/AuthRepository.js';
import { User } from '../../models/User.js';

const AUTH_BOOTSTRAP_TIMEOUT_MS = 1500;

/**
 * @typedef {Object} AuthViewModelState
 * @property {import('firebase/auth').User|null} user
 * @property {import('../../models/User.js').User|null} userProfile
 * @property {boolean} loading
 * @property {string|null} error
 * @property {string} language
 */

/**
 * AuthViewModel
 * ViewModel MVVM puro per la gestione della sessione di autenticazione
 * e operazioni di login/logout/onboarding.
 */
export class AuthViewModel extends BaseViewModel {
  /** @type {import('../../repository/auth/AuthRepository.js').AuthRepository} */
  repository;

  /**
   * @param {import('../../repository/auth/AuthRepository.js').AuthRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultAuthRepository, options = {}) {
    super(
      {
        user: null,
        userProfile: null,
        loading: Boolean(repository.isConfigured())
      },
      options
    );
    this.repository = repository;
    this._active = false;
    this._sessionId = 0;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {AuthViewModelState}
   */
  get state() {
    return /** @type {AuthViewModelState} */ (super.state);
  }

  /**
   * Avvia l'osservazione dello stato di autenticazione con protezione contro sessioni obsolete.
   * Restituisce una funzione di cleanup simmetrica per il ciclo di vita della View/Context.
   * @returns {() => void}
   */
  startSession = () => {
    if (!this.repository.isConfigured()) {
      this.setState({ loading: false });
      return () => {};
    }

    let active = true;
    this._active = true;

    const isCurrentSession = (id, uid) => active
      && this._active
      && this._sessionId === id
      && (this.repository.getCurrentAuthUser()?.uid || null) === uid;

    const fallbackTimer = setTimeout(() => {
      if (active) this.setState({ loading: false });
    }, AUTH_BOOTSTRAP_TIMEOUT_MS);

    const syncSession = async (currentUser) => {
      if (!active) return;
      clearTimeout(fallbackTimer);
      const currentSessionId = ++this._sessionId;
      const activeUid = currentUser?.uid || null;

      this.setState({
        user: currentUser,
        userProfile: null,
        loading: Boolean(activeUid)
      });

      try {
        if (!activeUid) {
          await this.repository.clearSessionUser();
          if (isCurrentSession(currentSessionId, activeUid)) {
            this.setState({ loading: false });
          }
          return;
        }
        const cachedProfile = await this.repository.getSessionUser(activeUid);
        if (!isCurrentSession(currentSessionId, activeUid)) return;
        const domainUser = cachedProfile || await this.repository.saveSessionUser(currentUser);
        if (isCurrentSession(currentSessionId, activeUid)) {
          this.setState({ userProfile: domainUser, loading: false });
        }
      } catch {
        if (isCurrentSession(currentSessionId, activeUid)) {
          this.setState({ userProfile: null, loading: false });
        }
      }
    };

    const unsubscribe = this.repository.subscribeAuthState(syncSession, () => {
      clearTimeout(fallbackTimer);
      if (active) this.setState({ loading: false });
    });

    return () => {
      active = false;
      this._active = false;
      this._sessionId += 1;
      clearTimeout(fallbackTimer);
      unsubscribe();
    };
  };

  /**
   * Aggiorna gli attributi del profilo dell'utente autenticato nella sessione attiva.
   * @param {Object} updates
   * @returns {Promise<import('../../models/User.js').User>}
   */
  updateUserProfile = async (updates) => {
    const uid = this.repository.getCurrentAuthUser()?.uid;
    if (!uid) throw new Error('No authenticated user found.');
    const currentSessionId = this._sessionId;
    const updated = await this.repository.updateSessionUser(uid, updates);
    if (
      this._active
      && this._sessionId === currentSessionId
      && this.repository.getCurrentAuthUser()?.uid === uid
    ) {
      this.setState({ userProfile: updated });
    }
    return updated;
  };

  /**
   * Aggiorna in memoria lo snapshot del profilo utente per la sessione corrente.
   * @param {import('../../models/User.js').User|null} profile
   */
  refreshUserProfile = (profile) => {
    const currentUser = this.repository.getCurrentAuthUser();
    const uid = currentUser?.uid;
    if (!uid) return;
    if (!profile || profile.uid === uid) {
      this.setState({ userProfile: profile || null });
    }
  };

  /**
   * Applica in memoria una patch parziale al profilo autenticato, verificando la corrispondenza UID.
   * @param {string|null|undefined} uid
   * @param {Object} patch
   */
  _patchCurrentProfile(uid, patch) {
    const currentUser = this.repository.getCurrentAuthUser();
    const currentUid = currentUser?.uid;
    if (!currentUid || (uid && uid !== currentUid)) return;
    const prev = this.state.userProfile;
    this.setState({
      userProfile: new User({
        ...prev,
        uid: currentUid,
        email: prev?.email ?? currentUser.email ?? null,
        username: prev?.username ?? currentUser.displayName ?? null,
        photoURL: prev?.photoURL ?? currentUser.photoURL ?? null,
        ...patch,
        updatedAt: new Date().toISOString()
      })
    });
  }

  /**
   * Aggiorna in memoria l'elenco `reviews` del profilo autenticato.
   * Se `userReviews` non è un array (es. eliminazione di un documento remoto già rimosso senza cache locale),
   * filtra `removedReviewId` dalla lista precedente invece di azzerarla.
   * @param {Array<Object>|null|undefined} userReviews
   * @param {string|null} [removedReviewId=null]
   * @param {string|null} [uid=null]
   */
  syncProfileReviews = (userReviews, removedReviewId = null, uid = null) => {
    const prev = this.state.userProfile;
    const nextReviews = Array.isArray(userReviews)
      ? userReviews
      : (prev?.reviews || []).filter((r) => r.id !== removedReviewId);
    this._patchCurrentProfile(uid, { reviews: nextReviews });
  };

  /**
   * Aggiorna in memoria l'elenco `friends` del profilo autenticato verificando `uid`.
   * @param {string} uid
   * @param {Array<string>} friends
   */
  syncProfileFriends = (uid, friends) => {
    if (!uid || !Array.isArray(friends)) return;
    this._patchCurrentProfile(uid, { friends });
  };

  /**
   * @param {boolean} [rememberMe=true]
   * @returns {Promise<import('../../backend/auth/authShared.js').AuthOutcome>}
   */
  login = (rememberMe = true) => this.repository.login(rememberMe);

  /**
   * @returns {Promise<import('../../backend/auth/authShared.js').AuthOutcome>}
   */
  consumeRedirectLogin = () => this.repository.consumeRedirectLogin();

  /**
   * @param {string} username
   * @returns {Promise<import('../../backend/auth/authShared.js').AuthOutcome>}
   */
  validateUsername = (username) => this.repository.validateUsername(username);

  /**
   * @returns {Promise<void>}
   */
  logout = () => this.repository.logout();

  /**
   * @param {import('firebase/auth').User|null} [user=null]
   * @returns {Promise<void>}
   */
  deleteUserProfile = (user = null) => this.repository.deleteUserProfile(user);

  /**
   * @returns {boolean}
   */
  isSignedIn = () => this.repository.isSignedIn();

  /**
   * @returns {import('../../backend/auth/authShared.js').PlatformAuthModule}
   */
  getPlatformCapabilities = () => this.repository.getPlatformCapabilities();
}

export default AuthViewModel;
