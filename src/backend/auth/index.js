import { auth } from '../firebase.js';
import { detectAuthPlatform } from './authPlatform.js';
import { AUTH_STRATEGIES, getAuthStrategy, getPlatformAuthModule } from './authStrategyRegistry.js';
import {
  createAuthOutcome,
  deleteAuthUser,
  ensureRecentAuth,
  getAuthErrorMessage,
  signOutAuthClient,
  subscribeAuthClientState,
  updateAuthDisplayName
} from './authShared.js';

export {
  AUTH_STRATEGIES,
  createAuthOutcome,
  deleteAuthUser,
  detectAuthPlatform,
  ensureRecentAuth,
  getAuthStrategy,
  getPlatformAuthModule,
  updateAuthDisplayName
};

/**
 * Route OAuth callback hashes to `/login` before React Router initializes using the active platform strategy.
 */
export function prepareOAuthCallbackRoute() {
  getAuthStrategy().prepareCallbackRoute();
}

/**
 * Check whether Firebase Auth is configured.
 * @returns {boolean}
 */
export function hasAuthClient() {
  return Boolean(auth);
}

/**
 * Return the currently signed-in Firebase Auth user, if any.
 * @returns {import('firebase/auth').User|null}
 */
export function getCurrentAuthUser() {
  return auth?.currentUser ?? null;
}

/**
 * Check whether Firebase Auth currently holds an active user session.
 * @returns {boolean}
 */
export function isSignedIn() {
  return Boolean(auth?.currentUser);
}

/**
 * Subscribe to Firebase Auth state changes.
 * @param {(user: import('firebase/auth').User|null) => void} onNext
 * @param {(error: Error) => void} [onError]
 * @returns {() => void}
 */
export function subscribeAuthState(onNext, onError = undefined) {
  return subscribeAuthClientState(auth, onNext, onError);
}

/**
 * Perform Google sign-in delegating to the active platform strategy (`generic`, `ios`, or `android`).
 * @param {boolean} [rememberMe=true]
 * @returns {Promise<import('./authShared.js').AuthOutcome>}
 */
export async function signInWithGoogle(rememberMe = true) {
  const authClient = auth;
  if (!authClient) {
    return createAuthOutcome('error', {
      errorMessage: 'Firebase Authentication is not configured.',
      errorTarget: 'auth'
    });
  }

  try {
    return await getAuthStrategy().signIn(authClient, { rememberMe });
  } catch (error) {
    return createAuthOutcome('error', {
      errorMessage: getAuthErrorMessage(error),
      messageKey: 'auth.loginFailed',
      errorTarget: 'auth'
    });
  }
}

/**
 * Resolve any pending Google redirect authentication via the active platform strategy.
 * @returns {Promise<import('./authShared.js').AuthOutcome>}
 */
export async function resolveRedirectAuth() {
  const authClient = auth;
  if (!authClient) return createAuthOutcome('none');
  return getAuthStrategy().resolveRedirect(authClient);
}

/**
 * Sign out from Firebase Auth.
 * @returns {Promise<void>}
 */
export async function signOutAuth() {
  await signOutAuthClient(auth);
}

export const authBackend = Object.freeze({
  getPlatformAuthModule,
  prepareOAuthCallbackRoute,
  hasAuthClient,
  getCurrentAuthUser,
  isSignedIn,
  subscribeAuthState,
  signInWithGoogle,
  resolveRedirectAuth,
  updateAuthDisplayName,
  signOutAuth,
  ensureRecentAuth,
  deleteAuthUser
});
