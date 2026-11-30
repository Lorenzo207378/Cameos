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
 * Android (Chrome, Samsung Internet, PWA standalone, Custom Tabs / WebView) authentication & Firebase strategy.
 * - Popup-first Google login with automatic redirect fallback (direct OAuth or Firebase redirect) when popups are blocked.
 * - Enables stalled-popup visibility/focus recovery and redirect storage-blocked detection.
 * - Uses full Firebase persistence chain and standard Firestore transport.
 * @type {import('./authShared.js').AuthPlatformStrategy}
 */
export const androidAuthStrategy = Object.freeze({
  os: 'android',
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

export default androidAuthStrategy;
