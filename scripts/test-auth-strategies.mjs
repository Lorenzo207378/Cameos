import assert from 'node:assert/strict';
import test from 'node:test';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  indexedDBLocalPersistence
} from 'firebase/auth';
import { detectAuthPlatform } from '../src/backend/auth/authPlatform.js';
import { createAuthOutcome } from '../src/backend/auth/authShared.js';
import {
  AUTH_STRATEGIES,
  getAuthStrategy,
  getPlatformAuthModule,
  iosAuthStrategy,
  webAuthStrategy
} from '../src/backend/auth/authStrategies.js';
import * as authIndex from '../src/backend/auth/index.js';
import { AuthRepository } from '../src/repository/auth/AuthRepository.js';

function makeWindow(standalone = false) {
  return {
    matchMedia: (query) => ({
      matches: standalone && query === '(display-mode: standalone)'
    })
  };
}

test('detectAuthPlatform classifies generic, iOS (including iPadOS), Android, and PWA standalone accurately', () => {
  assert.deepEqual(detectAuthPlatform({ navigatorObj: null, windowObj: null }), {
    os: 'generic',
    standalone: false
  });

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0' },
      windowObj: makeWindow(false)
    }),
    { os: 'generic', standalone: false }
  );

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 },
      windowObj: makeWindow(true)
    }),
    { os: 'generic', standalone: true }
  );

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15' },
      windowObj: makeWindow(false)
    }),
    { os: 'ios', standalone: false }
  );

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5, standalone: true },
      windowObj: makeWindow(false)
    }),
    { os: 'ios', standalone: true }
  );

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile' },
      windowObj: makeWindow(false)
    }),
    { os: 'android', standalone: false }
  );

  assert.deepEqual(
    detectAuthPlatform({
      navigatorObj: { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/130.0.0.0' },
      windowObj: makeWindow(true)
    }),
    { os: 'android', standalone: true }
  );
});

test('auth strategy resolution maps iOS WebKit vs Desktop/Android Web with platform-specific metadata', () => {
  assert.ok(Object.isFrozen(AUTH_STRATEGIES));
  assert.deepEqual(Object.keys(AUTH_STRATEGIES), ['ios', 'web']);
  assert.equal(getAuthStrategy({ os: 'ios', standalone: false }), iosAuthStrategy);
  assert.equal(getAuthStrategy({ os: 'generic', standalone: false }), webAuthStrategy);
  assert.equal(getAuthStrategy({ os: 'android', standalone: true }), webAuthStrategy);
  assert.equal(
    getAuthStrategy(/** @type {any} */ ({ os: 'unknown', standalone: false })),
    webAuthStrategy
  );

  assert.deepEqual(getPlatformAuthModule({ os: 'ios', standalone: true }), {
    os: 'ios',
    standalone: true,
    preferDirectOAuth: true,
    fallbackToRedirect: false,
    recoverStalledPopup: false
  });

  assert.deepEqual(getPlatformAuthModule({ os: 'android', standalone: false }), {
    os: 'android',
    standalone: false,
    preferDirectOAuth: false,
    fallbackToRedirect: true,
    recoverStalledPopup: true
  });

  assert.deepEqual(getPlatformAuthModule({ os: 'generic', standalone: false }), {
    os: 'generic',
    standalone: false,
    preferDirectOAuth: false,
    fallbackToRedirect: true,
    recoverStalledPopup: true
  });
});

test('Firebase Auth and Firestore init options differ safely between iOS WebKit and Desktop/Android Web', () => {
  const iosAuthOpts = iosAuthStrategy.getAuthInitOptions();
  const iosPersistence = Array.isArray(iosAuthOpts.persistence)
    ? iosAuthOpts.persistence
    : [iosAuthOpts.persistence];
  assert.deepEqual(iosPersistence, [browserLocalPersistence, browserSessionPersistence]);
  assert.equal(iosPersistence.length, 2);
  assert.equal('popupRedirectResolver' in iosAuthOpts, false);

  // Firebase's Node build aliases all browser persistence exports to InMemoryPersistence,
  // so verify iosAuthStrategy.getAuthInitOptions explicitly omits IndexedDB persistence and redirect iframe resolver.
  const iosInitSource = iosAuthStrategy.getAuthInitOptions.toString();
  assert.equal(iosInitSource.includes('indexedDBLocalPersistence'), false);
  assert.equal(iosInitSource.includes('browserPopupRedirectResolver'), false);

  const iosFirestoreOpts = iosAuthStrategy.getFirestoreInitOptions();
  assert.ok(iosFirestoreOpts);
  assert.equal(iosFirestoreOpts.experimentalForceLongPolling, true);
  assert.ok(iosFirestoreOpts.localCache);

  const webAuthOpts = webAuthStrategy.getAuthInitOptions();
  assert.deepEqual(webAuthOpts.persistence, [
    browserLocalPersistence,
    indexedDBLocalPersistence,
    browserSessionPersistence
  ]);
  assert.equal(webAuthOpts.popupRedirectResolver, browserPopupRedirectResolver);
  assert.equal(webAuthStrategy.getFirestoreInitOptions(), null);
});

test('iosAuthStrategy.resolveRedirect skips Firebase redirect iframe when no direct OAuth hash is present', async () => {
  const throwingAuthClient = /** @type {any} */ (
    new Proxy({}, {
      get() {
        throw new Error('Firebase getRedirectResult should not touch authClient on iOS without OAuth hash');
      }
    })
  );

  const outcome = await iosAuthStrategy.resolveRedirect(throwingAuthClient);
  assert.deepEqual(outcome, createAuthOutcome('none'));
});

test('createAuthOutcome normalizes every status and auth/index.js exposes the complete public facade', () => {
  const needsUsername = createAuthOutcome('needs_username', {
    user: /** @type {any} */ ({ uid: 'u1' }),
    messageKey: 'auth.googleUsernameNeeded'
  });
  assert.equal(needsUsername.needsUsername, true);
  assert.equal(needsUsername.redirected, false);
  assert.equal(needsUsername.user?.uid, 'u1');
  assert.equal(needsUsername.userProfile, null);
  assert.equal(needsUsername.errorMessage, null);

  const redirected = createAuthOutcome('redirected');
  assert.equal(redirected.redirected, true);
  assert.equal(redirected.needsUsername, false);

  const expectedExports = [
    'AUTH_STRATEGIES',
    'authBackend',
    'createAuthOutcome',
    'deleteAuthUser',
    'detectAuthPlatform',
    'ensureRecentAuth',
    'getAuthStrategy',
    'getCurrentAuthUser',
    'getPlatformAuthModule',
    'hasAuthClient',
    'isSignedIn',
    'prepareOAuthCallbackRoute',
    'resolveRedirectAuth',
    'signInWithGoogle',
    'signOutAuth',
    'subscribeAuthState',
    'updateAuthDisplayName'
  ];

  for (const key of expectedExports) {
    assert.ok(key in authIndex && authIndex[key] !== undefined, `Missing auth facade export "${key}"`);
  }
});

test('iosAuthStrategy and webAuthStrategy handle OAuth callback routing, direct errors and signIn guards cross-platform', async () => {
  const originalWindow = globalThis.window;
  const storage = new Map();
  let replacedUrl = null;

  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: {
        origin: 'https://cameos.app',
        pathname: '/Cameos/',
        search: '',
        hash: '#error=access_denied'
      },
      history: {
        replaceState(_state, _title, url) {
          replacedUrl = url;
        }
      },
      sessionStorage: {
        getItem: (key) => (storage.has(key) ? storage.get(key) : null),
        setItem: (key, value) => storage.set(key, String(value)),
        removeItem: (key) => storage.delete(key)
      }
    }
  });

  try {
    // 1. Callback route rewrite works identically on iOS and Web (Android/Desktop) when OAuth state is pending
    storage.set('cameos_google_oauth_state', JSON.stringify({ state: 's1', nonce: 'n1', rememberMe: true, createdAt: Date.now() }));
    iosAuthStrategy.prepareCallbackRoute();
    assert.equal(replacedUrl, '/Cameos/login#error=access_denied');

    replacedUrl = null;
    webAuthStrategy.prepareCallbackRoute();
    assert.equal(replacedUrl, '/Cameos/login#error=access_denied');

    // 2. Direct OAuth error hash is consumed cleanly on Web (Android/Desktop) without touching Firebase authClient
    const throwingAuthClient = /** @type {any} */ (new Proxy({}, {
      get() { throw new Error('Should consume direct OAuth hash before Firebase getRedirectResult'); }
    }));
    const webOutcome = await webAuthStrategy.resolveRedirect(throwingAuthClient);
    assert.equal(webOutcome.status, 'error');
    assert.equal(webOutcome.messageKey, 'auth.popupNotCompleted');
    assert.equal(storage.has('cameos_google_oauth_state'), false);

    // 3. iOS direct OAuth fails cleanly when VITE_GOOGLE_CLIENT_ID is missing
    const iosSignInOutcome = await iosAuthStrategy.signIn(throwingAuthClient, { rememberMe: true });
    assert.equal(iosSignInOutcome.status, 'error');
    assert.equal(iosSignInOutcome.messageKey, 'auth.googleClientNotConfigured');
  } finally {
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
    }
  }
});

test('AuthRepository delegates platform capabilities and redirect/login flows cleanly to injected authBackend', async () => {
  const calls = [];
  const fakeUser = /** @type {any} */ ({ uid: 'u42', displayName: 'Ada' });
  const fakeProfile = /** @type {any} */ ({ uid: 'u42', username: 'ada' });
  const fakeBackend = /** @type {any} */ ({
    hasAuthClient: () => true,
    getPlatformAuthModule: () => getPlatformAuthModule({ os: 'ios', standalone: true }),
    signInWithGoogle: async (rememberMe) => {
      calls.push(['signInWithGoogle', rememberMe]);
      return createAuthOutcome('redirected');
    },
    resolveRedirectAuth: async () => {
      calls.push(['resolveRedirectAuth']);
      return createAuthOutcome('authenticated', { user: fakeUser });
    }
  });
  const fakeUserRepo = /** @type {any} */ ({
    saveUser: async (user, username) => {
      calls.push(['saveUser', user.uid, username]);
      return fakeProfile;
    }
  });

  const repository = new AuthRepository(fakeBackend, fakeUserRepo);
  assert.equal(repository.getPlatformCapabilities().os, 'ios');
  assert.equal(repository.getPlatformCapabilities().preferDirectOAuth, true);

  const loginOutcome = await repository.login(false);
  assert.equal(loginOutcome.status, 'redirected');
  assert.equal(loginOutcome.redirected, true);

  const [firstRedirect, secondRedirect] = await Promise.all([
    repository.consumeRedirectLogin(),
    repository.consumeRedirectLogin()
  ]);
  assert.equal(firstRedirect.status, 'authenticated');
  assert.equal(secondRedirect, firstRedirect);
  assert.deepEqual(calls, [
    ['signInWithGoogle', false],
    ['resolveRedirectAuth'],
    ['saveUser', 'u42', null]
  ]);
});
