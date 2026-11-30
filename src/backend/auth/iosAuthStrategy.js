import {
  browserLocalPersistence,
  browserSessionPersistence
} from 'firebase/auth';
import { memoryLocalCache } from 'firebase/firestore';
import {
  consumeDirectOAuthCallback,
  createAuthOutcome,
  prepareDirectOAuthCallbackRoute,
  startDirectGoogleOAuth
} from './authShared.js';

/**
 * iOS (Safari, Chrome iOS, PWA standalone — WebKit) authentication & Firebase strategy.
 * - Uses direct Google OAuth v2 (`id_token`) instead of Firebase popups/iframes.
 * - Avoids `indexedDBLocalPersistence` and preemptive `browserPopupRedirectResolver` iframe on WebKit.
 * - Forces Firestore long-polling (`experimentalForceLongPolling`) with memory cache to avoid WebChannel crashes.
 * @type {import('./authShared.js').AuthPlatformStrategy}
 */
export const iosAuthStrategy = Object.freeze({
  os: 'ios',
  preferDirectOAuth: true,
  fallbackToRedirect: false,
  recoverStalledPopup: false,

  getAuthInitOptions() {
    return {
      persistence: [
        browserLocalPersistence,
        browserSessionPersistence
      ]
    };
  },

  getFirestoreInitOptions() {
    return {
      experimentalForceLongPolling: true,
      localCache: memoryLocalCache()
    };
  },

  prepareCallbackRoute() {
    prepareDirectOAuthCallbackRoute();
  },

  async signIn(_authClient, { rememberMe }) {
    return startDirectGoogleOAuth(rememberMe);
  },

  async resolveRedirect(authClient) {
    const directOutcome = await consumeDirectOAuthCallback(authClient);
    return directOutcome || createAuthOutcome('none');
  }
});

export default iosAuthStrategy;
