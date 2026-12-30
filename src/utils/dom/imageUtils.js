export const DEFAULT_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
const TMDB_IMAGE_URL_REGEX = /^(https:\/\/image\.tmdb\.org\/t\/p\/)\w+\/(.+)$/;
const TMDB_POSTER_WIDTHS = [185, 342, 500];
const TMDB_STILL_WIDTHS = [185, 300, 780];

/**
 * Genera un placeholder SVG vettoriale minimale (sagoma film/persona/fotogramma) per immagini mancanti.
 * @param {number} width
 * @param {number} height
 * @param {'poster'|'profile'|'frame'} kind
 * @returns {string}
 */
const makeSvgPlaceholder = (width, height, kind) => {
  const cx = width / 2;
  const cy = height / 2;
  const unit = Math.round(Math.min(width, height) * 0.24);
  const stroke = '#334155';
  const accent = '#10b981';

  let iconSvg;
  if (kind === 'profile') {
    const headR = Math.round(unit * 0.62);
    const headY = Math.round(cy - unit * 0.35);
    const shoulderW = Math.round(unit * 1.45);
    const shoulderY = Math.round(cy + unit * 1.1);
    iconSvg =
      `<circle cx="${cx}" cy="${headY}" r="${headR}" fill="rgba(148,163,184,0.16)" stroke="${stroke}" stroke-width="2.5"/>` +
      `<path d="M ${cx - shoulderW} ${shoulderY} C ${cx - shoulderW} ${cy + unit * 0.22}, ${cx + shoulderW} ${cy + unit * 0.22}, ${cx + shoulderW} ${shoulderY}" fill="rgba(148,163,184,0.12)" stroke="${stroke}" stroke-width="2.5" stroke-linecap="round"/>`;
  } else {
    const boxW = Math.round(unit * 1.65);
    const boxH = Math.round(unit * 1.15);
    const x = Math.round(cx - boxW / 2);
    const y = Math.round(cy - boxH / 2);
    const triX = Math.round(cx - unit * 0.14);
    const triSize = Math.round(unit * 0.28);
    iconSvg =
      `<rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="10" fill="rgba(16,185,129,0.06)" stroke="${stroke}" stroke-width="2.5"/>` +
      `<polygon points="${triX},${cy - triSize} ${triX},${cy + triSize} ${triX + Math.round(triSize * 1.55)},${cy}" fill="${accent}" opacity="0.45"/>`;
  }

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><radialGradient id="g" cx="50%" cy="40%" r="70%"><stop offset="0%" stop-color="#1a1f2c"/><stop offset="100%" stop-color="#11131a"/></radialGradient></defs>` +
    `<rect width="100%" height="100%" fill="url(#g)"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${Math.round(unit * 1.45)}" fill="rgba(16,185,129,0.045)"/>` +
    iconSvg +
    `</svg>`
  )}`;
};

export const IMAGE_PLACEHOLDERS = Object.freeze({
  POSTER: makeSvgPlaceholder(500, 750, 'poster'),
  BACKDROP: makeSvgPlaceholder(780, 440, 'frame'),
  PROFILE: makeSvgPlaceholder(185, 278, 'profile'),
  STILL: makeSvgPlaceholder(300, 169, 'frame')
});

/**
 * Converte un path relativo TMDB (es. '/abc.jpg') in URL completo.
 * Il chiamante sceglie il placeholder in assenza di un path.
 * @param {string|null|undefined} path
 * @param {string} size
 * @param {string} [baseUrl=DEFAULT_IMAGE_BASE_URL]
 * @returns {string|null}
 */
export function buildTmdbImageUrl(path, size, baseUrl = DEFAULT_IMAGE_BASE_URL) {
  if (!path) return null;
  return /^https?:\/\//i.test(path) ? path : `${baseUrl}/${size}${path}`;
}

/**
 * Preserve an existing model URL, falling back to the raw TMDB path.
 * @param {string|null|undefined} url
 * @param {string|null|undefined} path
 * @param {string} size
 * @returns {string|null}
 */
export function normalizeImageUrl(url, path, size) {
  return typeof url === 'string' && url ? url : buildTmdbImageUrl(path, size);
}

/**
 * Normalize poster and backdrop URLs from domain data or a TMDb response.
 * @param {Object} data
 * @param {string|null} [data.posterUrl]
 * @param {string|null} [data.backdropUrl]
 * @param {string|null} [data.poster_path]
 * @param {string|null} [data.backdrop_path]
 * @returns {{posterUrl: string|null, backdropUrl: string|null}}
 */
export function normalizeMediaArtwork(data) {
  return {
    posterUrl: normalizeImageUrl(data.posterUrl, data.poster_path, 'w500'),
    backdropUrl: normalizeImageUrl(data.backdropUrl, data.backdrop_path, 'w1280')
  };
}

/**
 * Resolve an image URL string with placeholder fallback and optional TMDb size resize.
 * @param {string|null|undefined} imageUrl
 * @param {string} [placeholder=IMAGE_PLACEHOLDERS.POSTER]
 * @param {string} [size] Optional TMDb image size; other URLs and placeholders are preserved.
 * @returns {string}
 */
export function resolveImageUrl(imageUrl, placeholder = IMAGE_PLACEHOLDERS.POSTER, size = undefined) {
  const url = typeof imageUrl === 'string' && imageUrl ? imageUrl : placeholder;
  return size && url !== placeholder
    ? url.replace(TMDB_IMAGE_URL_REGEX, (_, prefix, path) => `${prefix}${size}/${path}`)
    : url;
}

/**
 * Resolves the profile image URL for an actor or cameo member across formats and fallbacks.
 * @param {Object} [member]
 * @returns {string}
 */
export function getProfileSrc(member) {
  if (!member) return IMAGE_PLACEHOLDERS.PROFILE;
  if (typeof member.getProfileUrl === 'function') {
    return member.getProfileUrl();
  }
  return normalizeImageUrl(member.profileUrl, member.profile_path, 'w185') ?? IMAGE_PLACEHOLDERS.PROFILE;
}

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
  const match = typeof url === 'string' ? TMDB_IMAGE_URL_REGEX.exec(url) : null;
  if (!match) return undefined;
  const [, prefix, path] = match;
  const widths = isStill ? TMDB_STILL_WIDTHS : TMDB_POSTER_WIDTHS;
  return widths.map((w) => `${prefix}w${w}/${path} ${w}w`).join(', ');
}
