import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  deleteUser,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile
} from 'firebase/auth';

/** @typedef {'authenticated'|'needs_username'|'redirected'|'error'|'none'} AuthOutcomeStatus */

/**
 * @typedef {Object} AuthOutcome
 * @property {AuthOutcomeStatus} status
 * @property {import('firebase/auth').User|null} user
 * @property {import('../../models/User.js').User|null} userProfile
 * @property {boolean} needsUsername
 * @property {boolean} redirected
 * @property {string|null} messageKey
 * @property {string|null} errorMessage
 * @property {'auth'|'username'|null} errorTarget
 */

/**
 * @typedef {Object} PlatformAuthModule
 * @property {import('./authPlatform.js').AuthPlatformOS} os
 * @property {boolean} standalone
 * @property {boolean} preferDirectOAuth
 * @property {boolean} fallbackToRedirect
 * @property {boolean} recoverStalledPopup
 */

/**
 * @typedef {Object} DirectOAuthState
 * @property {string} state
 * @property {string} nonce
 * @property {boolean} rememberMe
 * @property {number} createdAt
 */

/**
 * @typedef {Object} AuthPlatformStrategy
 * @property {import('./authPlatform.js').AuthPlatformOS} os
 * @property {boolean} preferDirectOAuth
 * @property {boolean} fallbackToRedirect
 * @property {boolean} recoverStalledPopup
 * @property {() => import('firebase/auth').Dependencies} getAuthInitOptions
 * @property {() => import('firebase/firestore').FirestoreSettings|null} getFirestoreInitOptions
 * @property {() => void} prepareCallbackRoute
 * @property {(authClient: import('firebase/auth').Auth, options: { rememberMe: boolean }) => Promise<AuthOutcome>} signIn
 * @property {(authClient: import('firebase/auth').Auth) => Promise<AuthOutcome>} resolveRedirect
 */

const googleProvider = new GoogleAuthProvider();
const PENDING_REDIRECT_FLAG = 'cameos_pending_google_redirect';
const DIRECT_OAUTH_STATE_KEY = 'cameos_google_oauth_state';
const DIRECT_OAUTH_TTL_MS = 10 * 60 * 1000;
const RECENT_LOGIN_MAX_AGE_MS = 4 * 60 * 1000;
const POPUP_FALLBACK_ERROR_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment'
]);

/**
 * @param {*} error
 * @returns {string|null}
 */
export function getAuthErrorCode(error) {
  return error && typeof error === 'object' && 'code' in error && typeof error.code === 'string'
    ? error.code
    : null;
}

/**
 * @param {*} error
 * @returns {string|null}
 */
export function getAuthErrorMessage(error) {
  return error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : null;
}

/**
 * @returns {string}
 */
export function getGoogleClientId() {
  return (import.meta.env?.VITE_GOOGLE_CLIENT_ID || '').trim();
}

/**
 * @returns {string}
 */
export function getAppBasePath() {
  const raw = import.meta.env?.BASE_URL || '/Cameos/';
  return raw.endsWith('/') ? raw : `${raw}/`;
}

/**
 * @param {boolean} rememberMe
 * @returns {import('firebase/auth').Persistence}
 */
export function resolveAuthPersistence(rememberMe) {
  return rememberMe ? browserLocalPersistence : browserSessionPersistence;
}

/**
 * @returns {string}
 */
function generateOAuthToken() {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

/**
 * @param {string} token
 * @returns {{ nonce?: string }|null}
 */
function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

/**
 * @param {string} key
 * @returns {string|null}
 */
export function readSessionItem(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * @param {string} key
 * @param {string|null} value
 * @returns {boolean}
 */
export function writeSessionItem(key, value) {
  try {
    if (value === null) {
      window.sessionStorage.removeItem(key);
    } else {
      window.sessionStorage.setItem(key, value);
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * @returns {DirectOAuthState|null}
 */
function readDirectOAuthState() {
  const raw = readSessionItem(DIRECT_OAUTH_STATE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Create a normalized outcome object shared across popup, redirect, direct OAuth, and username steps.
 * @param {AuthOutcomeStatus} status
 * @param {Partial<AuthOutcome>} [details={}]
 * @returns {AuthOutcome}
 */
export function createAuthOutcome(
  status,
  {
    user = undefined,
    userProfile = undefined,
    messageKey = undefined,
    errorMessage = undefined,
    errorTarget = undefined
  } = {}
) {
  return {
    status,
    user: user ?? null,
    userProfile: userProfile ?? null,
    needsUsername: status === 'needs_username',
    redirected: status === 'redirected',
    messageKey: messageKey ?? null,
    errorMessage: errorMessage ?? null,
    errorTarget: errorTarget ?? null
  };
}

/**
 * Route direct Google OAuth hash callbacks returned on the app base URL to the login route
 * before React Router initializes.
 */
export function prepareDirectOAuthCallbackRoute() {
  if (typeof window === 'undefined') return;
  const hash = window.location.hash || '';
  if (!hash || (!hash.includes('id_token=') && !hash.includes('error='))) return;
  if (!readDirectOAuthState()) return;

  const loginPath = `${getAppBasePath()}login`;
  if (window.location.pathname !== loginPath) {
    window.history.replaceState(null, '', `${loginPath}${hash}`);
  }
}

/**
 * Start a direct Google OAuth v2 implicit `id_token` redirect (primary flow on iOS WebKit,
 * optional fallback on Android/Generic when `VITE_GOOGLE_CLIENT_ID` is configured).
 * @param {boolean} rememberMe
 * @returns {AuthOutcome}
 */
export function startDirectGoogleOAuth(rememberMe) {
  const clientId = getGoogleClientId();
  if (!clientId) {
    return createAuthOutcome('error', {
      messageKey: 'auth.googleClientNotConfigured',
      errorTarget: 'auth'
    });
  }

  const state = generateOAuthToken();
  const nonce = generateOAuthToken();
  const saved = writeSessionItem(
    DIRECT_OAUTH_STATE_KEY,
    JSON.stringify({
      state,
      nonce,
      rememberMe: Boolean(rememberMe),
      createdAt: Date.now()
    })
  );
  if (!saved) {
    return createAuthOutcome('error', {
      messageKey: 'auth.redirectStorageBlocked',
      errorTarget: 'auth'
    });
  }

  const redirectUri = new URL(getAppBasePath(), window.location.origin).toString();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'id_token',
    scope: 'openid email profile',
    state,
    nonce,
    prompt: 'select_account'
  });

  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  return createAuthOutcome('redirected');
}

/**
 * Consume a direct Google OAuth hash callback (`#id_token=...` or `#error=...`) if present.
 * @param {import('firebase/auth').Auth} authClient
 * @returns {Promise<AuthOutcome|null>}
 */
export async function consumeDirectOAuthCallback(authClient) {
  if (typeof window === 'undefined') return null;

  const rawHash = window.location.hash || '';
  if (!rawHash.startsWith('#')) return null;

  const params = new URLSearchParams(rawHash.slice(1));
  const idToken = params.get('id_token');
  const oauthError = params.get('error');
  if (!idToken && !oauthError) return null;

  const pending = readDirectOAuthState();
  writeSessionItem(DIRECT_OAUTH_STATE_KEY, null);
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);

  if (oauthError) {
    return oauthError === 'access_denied'
      ? createAuthOutcome('error', { messageKey: 'auth.popupNotCompleted', errorTarget: 'auth' })
      : createAuthOutcome('error', {
        errorMessage: params.get('error_description') || oauthError,
        messageKey: 'auth.loginFailed',
        errorTarget: 'auth'
      });
  }

  const isFreshState = Boolean(
    pending
    && pending.state
    && pending.state === params.get('state')
    && Date.now() - Number(pending.createdAt || 0) <= DIRECT_OAUTH_TTL_MS
  );
  const claims = isFreshState && idToken ? decodeJwtPayload(idToken) : null;
  if (!pending || !isFreshState || !claims?.nonce || claims.nonce !== pending.nonce) {
    return createAuthOutcome('error', {
      messageKey: 'auth.loginFailed',
      errorTarget: 'auth'
    });
  }

  await setPersistence(authClient, resolveAuthPersistence(pending.rememberMe));
  const credential = GoogleAuthProvider.credential(idToken);
  const userCredential = await signInWithCredential(authClient, credential);
  return createAuthOutcome('authenticated', { user: userCredential.user });
}

/**
 * Start a Firebase `signInWithRedirect` flow tracking pending redirect state in sessionStorage.
 * @param {import('firebase/auth').Auth} authClient
 * @param {boolean} rememberMe
 * @returns {Promise<AuthOutcome>}
 */
export async function startFirebaseRedirectAuth(authClient, rememberMe) {
  writeSessionItem(PENDING_REDIRECT_FLAG, '1');
  try {
    await setPersistence(authClient, resolveAuthPersistence(rememberMe));
    await signInWithRedirect(authClient, googleProvider, browserPopupRedirectResolver);
    return createAuthOutcome('redirected');
  } catch (error) {
    writeSessionItem(PENDING_REDIRECT_FLAG, null);
    throw error;
  }
}

/**
 * Trigger Google popup sign-in synchronously before any `await`, falling back to direct OAuth
 * or Firebase redirect when popups are blocked or unsupported.
 * @param {import('firebase/auth').Auth} authClient
 * @param {Object} options
 * @param {boolean} options.rememberMe
 * @param {boolean} options.fallbackToRedirect
 * @returns {Promise<AuthOutcome>}
 */
export async function signInWithPopupAndFallback(authClient, { rememberMe, fallbackToRedirect }) {
  try {
    const credential = await signInWithPopup(authClient, googleProvider, browserPopupRedirectResolver);
    await setPersistence(authClient, resolveAuthPersistence(rememberMe));
    return createAuthOutcome('authenticated', { user: credential?.user ?? null });
  } catch (error) {
    const code = getAuthErrorCode(error);
    if (fallbackToRedirect && code && POPUP_FALLBACK_ERROR_CODES.has(code)) {
      return getGoogleClientId()
        ? startDirectGoogleOAuth(rememberMe)
        : startFirebaseRedirectAuth(authClient, rememberMe);
    }
    throw error;
  }
}

/**
 * Resolve any pending Firebase redirect login result (`getRedirectResult`).
 * @param {import('firebase/auth').Auth} authClient
 * @returns {Promise<AuthOutcome>}
 */
export async function consumeFirebaseRedirectAuth(authClient) {
  const wasPending = readSessionItem(PENDING_REDIRECT_FLAG) === '1';
  if (wasPending) writeSessionItem(PENDING_REDIRECT_FLAG, null);

  const credential = await getRedirectResult(authClient, browserPopupRedirectResolver);
  if (credential?.user) {
    return createAuthOutcome('authenticated', { user: credential.user });
  }
  if (wasPending && !authClient.currentUser) {
    return createAuthOutcome('error', {
      messageKey: 'auth.redirectStorageBlocked',
      errorTarget: 'auth'
    });
  }
  return createAuthOutcome('none');
}

/**
 * Subscribe to Firebase Auth state changes on the supplied Auth instance.
 * @param {import('firebase/auth').Auth|null} authClient
 * @param {(user: import('firebase/auth').User|null) => void} onNext
 * @param {(error: Error) => void} [onError]
 * @returns {() => void}
 */
export function subscribeAuthClientState(authClient, onNext, onError = undefined) {
  if (!authClient) return () => {};
  return onAuthStateChanged(authClient, onNext, onError);
}

/**
 * Update the Firebase Auth display name for the given user.
 * @param {import('firebase/auth').User} user
 * @param {string} displayName
 * @returns {Promise<void>}
 */
export async function updateAuthDisplayName(user, displayName) {
  await updateProfile(user, { displayName });
}

/**
 * Sign out from the given Firebase Auth client.
 * @param {import('firebase/auth').Auth|null} authClient
 * @returns {Promise<void>}
 */
export async function signOutAuthClient(authClient) {
  if (authClient) {
    await signOut(authClient);
  }
}

/**
 * Proactively reauthenticate via popup before destructive operations when the session timestamp is stale.
 * @param {import('firebase/auth').User} user
 * @returns {Promise<void>}
 */
export async function ensureRecentAuth(user) {
  const lastSignInTime = user?.metadata?.lastSignInTime;
  if (!lastSignInTime) return;
  const lastSignInMs = Date.parse(lastSignInTime);
  if (!Number.isFinite(lastSignInMs) || Date.now() - lastSignInMs >= RECENT_LOGIN_MAX_AGE_MS) {
    await reauthenticateWithPopup(user, googleProvider, browserPopupRedirectResolver);
  }
}

/**
 * Delete the Firebase Auth account, reauthenticating via popup if required.
 * @param {import('firebase/auth').User} user
 * @returns {Promise<void>}
 */
export async function deleteAuthUser(user) {
  try {
    await deleteUser(user);
  } catch (error) {
    if (getAuthErrorCode(error) === 'auth/requires-recent-login') {
      await reauthenticateWithPopup(user, googleProvider, browserPopupRedirectResolver);
      await deleteUser(user);
    } else {
      throw error;
    }
  }
}
