/**
 * @typedef {'ios'|'android'|'generic'} AuthPlatformOS
 */

/**
 * @typedef {Object} DetectedAuthPlatform
 * @property {AuthPlatformOS} os
 * @property {boolean} standalone
 */

/**
 * Detect active runtime platform (`ios`, `android`, or `generic`) and PWA standalone display mode.
 * Single Source of Truth shared by Firebase bootstrap (`firebase.js`) and auth login strategies.
 *
 * @param {Object} [env={}]
 * @param {{ userAgent?: string, platform?: string, maxTouchPoints?: number, standalone?: boolean }|null} [env.navigatorObj]
 * @param {{ matchMedia?: (query: string) => { matches: boolean } }|null} [env.windowObj]
 * @returns {DetectedAuthPlatform}
 */
export function detectAuthPlatform({
  navigatorObj = typeof navigator !== 'undefined' ? navigator : null,
  windowObj = typeof window !== 'undefined' ? window : null
} = {}) {
  if (!navigatorObj || !windowObj) {
    return { os: 'generic', standalone: false };
  }

  const ua = navigatorObj.userAgent || '';
  const isIOS = /iPad|iPhone|iPod/i.test(ua)
    || (navigatorObj.platform === 'MacIntel' && Number(navigatorObj.maxTouchPoints || 0) > 1);
  const isAndroid = !isIOS && /Android/i.test(ua);
  /** @type {AuthPlatformOS} */
  const os = isIOS ? 'ios' : (isAndroid ? 'android' : 'generic');
  const standalone = Boolean(
    /** @type {{ standalone?: boolean }} */ (navigatorObj).standalone
    || windowObj.matchMedia?.('(display-mode: standalone)')?.matches
  );

  return { os, standalone };
}
