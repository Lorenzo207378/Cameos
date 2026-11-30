import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence
} from 'firebase/auth';
import {
  consumeDirectOAuthCallback,
  consumeFirebaseRedirectAuth,
  prepareDirectOAuthCallbackRoute,
  signInWithPopupAndFallback
} from './authShared.js';

/**
 * Generic (Desktop / default web browsers) authentication & Firebase strategy.
 * - Popup-first Google login with redirect fallback when popups are blocked or unsupported.
 * - Uses full Firebase persistence chain and default Firestore transport.
 * @type {import('./authShared.js').AuthPlatformStrategy}
 */
export const genericAuthStrategy = Object.freeze({
  os: 'generic',
  preferDirectOAuth: false,
  fallbackToRedirect: true,
  recoverStalledPopup: true,

  getAuthInitOptions() {
    return {
      persistence: [
        browserLocalPersistence,
        indexedDBLocalPersistence,
        browserSessionPersistence
      ],
      popupRedirectResolver: browserPopupRedirectResolver
    };
  },

  getFirestoreInitOptions() {
    return null;
  },

  prepareCallbackRoute() {
    prepareDirectOAuthCallbackRoute();
  },

  async signIn(authClient, { rememberMe }) {
    return signInWithPopupAndFallback(authClient, {
      rememberMe,
      fallbackToRedirect: true
    });
  },

  async resolveRedirect(authClient) {
    const directOutcome = await consumeDirectOAuthCallback(authClient);
    if (directOutcome) return directOutcome;
    return consumeFirebaseRedirectAuth(authClient);
  }
});

export default genericAuthStrategy;
