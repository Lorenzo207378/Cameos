import { detectAuthPlatform } from './authPlatform.js';
import { genericAuthStrategy } from './genericAuthStrategy.js';
import { iosAuthStrategy } from './iosAuthStrategy.js';
import { androidAuthStrategy } from './androidAuthStrategy.js';

export const AUTH_STRATEGIES = Object.freeze({
  generic: genericAuthStrategy,
  ios: iosAuthStrategy,
  android: androidAuthStrategy
});

/**
 * Resolve the platform-specific auth strategy (`ios`, `android`, or `generic`).
 * @param {import('./authPlatform.js').DetectedAuthPlatform} [platform]
 * @returns {import('./authShared.js').AuthPlatformStrategy}
 */
export function getAuthStrategy(platform = undefined) {
  const resolvedPlatform = platform ?? detectAuthPlatform();
  return AUTH_STRATEGIES[resolvedPlatform.os] || AUTH_STRATEGIES.generic;
}

/**
 * Return platform capabilities metadata for the active runtime (or injected platform descriptor).
 * @param {import('./authPlatform.js').DetectedAuthPlatform} [platform]
 * @returns {import('./authShared.js').PlatformAuthModule}
 */
export function getPlatformAuthModule(platform = undefined) {
  const resolvedPlatform = platform ?? detectAuthPlatform();
  const strategy = getAuthStrategy(resolvedPlatform);
  return {
    os: strategy.os,
    standalone: resolvedPlatform.standalone,
    preferDirectOAuth: strategy.preferDirectOAuth,
    fallbackToRedirect: strategy.fallbackToRedirect,
    recoverStalledPopup: strategy.recoverStalledPopup
  };
}
