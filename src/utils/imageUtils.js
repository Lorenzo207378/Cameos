import { useEffect, useState } from 'react';

const IMAGE_PRELOAD_TIMEOUT_MS = 1200;
const TMDB_IMAGE_URL_REGEX = /^(https:\/\/image\.tmdb\.org\/t\/p\/)\w+(\/.+)$/;
const TMDB_POSTER_WIDTHS = [185, 342, 500];
const TMDB_STILL_WIDTHS = [185, 300, 780];

/**
 * Resolve the detail-page backdrop/still size for the active viewport,
 * keeping hero backdrop and MediaTrailerCard aligned on one cached URL.
 * @param {boolean} isMobile
 * @returns {'w780'|'w1280'}
 */
export function getDetailBackdropSize(isMobile) {
  return isMobile ? 'w780' : 'w1280';
}

/**
 * Build an HTML `srcSet` string for TMDb image URLs; returns `undefined` for placeholders or non-TMDb URLs.
 * @param {string|null|undefined} url
 * @param {boolean} [isStill=false]
 * @returns {string|undefined}
 */
export function buildTmdbSrcSet(url, isStill = false) {
  if (typeof url !== 'string' || !TMDB_IMAGE_URL_REGEX.test(url)) return undefined;
  const widths = isStill ? TMDB_STILL_WIDTHS : TMDB_POSTER_WIDTHS;
  return widths.map((w) => `${url.replace(TMDB_IMAGE_URL_REGEX, `$1w${w}$2`)} ${w}w`).join(', ');
}

/**
 * Wait for all distinct images to load and decode; errors settle without blocking the page.
 * Accepts plain URLs or `{ src, srcSet, sizes }` entries so responsive images are not double-fetched.
 * @param {Array<string|{ src: string, srcSet?: string, sizes?: string }|null|undefined>} urls
 * @param {() => void} onReady
 * @param {Object} [options={}]
 * @param {number} [options.timeoutMs=0]
 * @param {ReferrerPolicy} [options.referrerPolicy]
 * @returns {() => void}
 */
export function preloadImages(urls, onReady, { timeoutMs = 0, referrerPolicy = undefined } = {}) {
  const seen = new Set();
  /** @type {Array<string|{ src: string, srcSet?: string, sizes?: string }>} */
  const sources = [];
  for (const entry of urls) {
    const key = typeof entry === 'string'
      ? entry
      : (entry?.src ? `${entry.src}|${entry.srcSet || ''}|${entry.sizes || ''}` : '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    sources.push(/** @type {string|{ src: string, srcSet?: string, sizes?: string }} */ (entry));
  }
  const images = sources.map(() => new Image());
  let active = true;
  let pending = images.length;
  let timer;
  const finish = () => {
    if (!active) return;
    active = false;
    clearTimeout(timer);
    onReady();
  };
  if (pending && timeoutMs > 0) timer = setTimeout(finish, timeoutMs);
  if (!pending) queueMicrotask(finish);

  images.forEach((image, index) => {
    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      pending -= 1;
      if (!pending) finish();
    };
    image.onload = () => {
      if (typeof image.decode === 'function') image.decode().then(settle, settle);
      else settle();
    };
    image.onerror = settle;
    if (referrerPolicy) image.referrerPolicy = referrerPolicy;
    const entry = sources[index];
    if (typeof entry === 'string') {
      image.src = entry;
    } else {
      if (entry.sizes) image.sizes = entry.sizes;
      if (entry.srcSet) image.srcset = entry.srcSet;
      image.src = entry.src;
    }
  });

  return () => {
    active = false;
    clearTimeout(timer);
    images.forEach((image) => {
      image.onload = null;
      image.onerror = null;
    });
  };
}

/** Image readiness belongs to the full URL set, including changes for the same page or language. */
export function useImagesReady(pageKey, urls, { timeoutMs = 0 } = {}) {
  const sourcesKey = JSON.stringify([...new Set(urls.filter(Boolean))]);
  const requestKey = pageKey === null ? null : `${pageKey}:${sourcesKey}`;
  const [readyKey, setReadyKey] = useState(/** @type {string|null} */ (null));

  useEffect(() => {
    if (requestKey === null) return undefined;
    return preloadImages(JSON.parse(sourcesKey), () => setReadyKey(requestKey), { timeoutMs });
  }, [requestKey, sourcesKey, timeoutMs]);

  return requestKey !== null && readyKey === requestKey;
}

export function useMovieImagesReady(movieId, backdropSrc, posterSrc) {
  const urls = [backdropSrc, posterSrc].filter((src) => typeof src === 'string' && src.startsWith('http'));
  // Failed or slow images must not keep the page on the loading screen.
  return useImagesReady(movieId, urls, { timeoutMs: IMAGE_PRELOAD_TIMEOUT_MS });
}
