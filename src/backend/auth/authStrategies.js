import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence
} from 'firebase/auth';
import { memoryLocalCache } from 'firebase/firestore';
import { detectAuthPlatform } from './authPlatform.js';
import {
  consumeDirectOAuthCallback,
  consumeFirebaseRedirectAuth,
  createAuthOutcome,
  prepareDirectOAuthCallbackRoute,
  signInWithPopupAndFallback,
  startDirectGoogleOAuth
} from './authShared.js';

/**
 * Strategia iOS / iPadOS (Safari, Chrome iOS, PWA standalone — WebKit):
 * - OAuth Google diretto (`id_token`) al posto di popup/iframe Firebase.
 * - Omette `indexedDBLocalPersistence` e `browserPopupRedirectResolver` su WebKit.
 * - Forza Firestore long-polling con cache in memoria per evitare crash WebChannel.
 * @type {import('./authShared.js').AuthPlatformStrategy}
 */
export const iosAuthStrategy = Object.freeze({
  id: 'ios',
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
    // Su iOS consuma solo eventuale callback OAuth diretto evitando iframe Firebase `getRedirectResult`.
    const directOutcome = await consumeDirectOAuthCallback(authClient);
    return directOutcome || createAuthOutcome('none');
  }
});

/**
 * Strategia Web standard (Desktop e Android — Chrome, Firefox, Edge, Samsung Internet, PWA):
 * - Login popup-first con fallback automatico a redirect (OAuth diretto o Firebase) se il popup e' bloccato.
 * - Catena completa di persistenza Firebase e trasporto Firestore predefinito.
 * @type {import('./authShared.js').AuthPlatformStrategy}
 */
export const webAuthStrategy = Object.freeze({
  id: 'web',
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
    // Consuma prima un eventuale callback OAuth diretto, altrimenti controlla il redirect Firebase.
    const directOutcome = await consumeDirectOAuthCallback(authClient);
    if (directOutcome) return directOutcome;
    return consumeFirebaseRedirectAuth(authClient);
  }
});

export const AUTH_STRATEGIES = Object.freeze({
  ios: iosAuthStrategy,
  web: webAuthStrategy
});

/**
 * Seleziona la strategia effettiva di piattaforma (`ios` su WebKit iOS/iPadOS, `web` su Desktop/Android).
 * @param {import('./authPlatform.js').DetectedAuthPlatform} [platform]
 * @returns {import('./authShared.js').AuthPlatformStrategy}
 */
export function getAuthStrategy(platform = undefined) {
  const resolvedPlatform = platform ?? detectAuthPlatform();
  return resolvedPlatform.os === 'ios' ? iosAuthStrategy : webAuthStrategy;
}

/**
 * Restituisce i metadati delle capability auth per la piattaforma attiva (preservando `os` e `standalone`).
 * @param {import('./authPlatform.js').DetectedAuthPlatform} [platform]
 * @returns {import('./authShared.js').PlatformAuthModule}
 */
export function getPlatformAuthModule(platform = undefined) {
  const resolvedPlatform = platform ?? detectAuthPlatform();
  const strategy = getAuthStrategy(resolvedPlatform);
  return {
    os: resolvedPlatform.os,
    standalone: resolvedPlatform.standalone,
    preferDirectOAuth: strategy.preferDirectOAuth,
    fallbackToRedirect: strategy.fallbackToRedirect,
    recoverStalledPopup: strategy.recoverStalledPopup
  };
}
