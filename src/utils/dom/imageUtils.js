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
