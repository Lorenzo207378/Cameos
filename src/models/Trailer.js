import { DEFAULT_LANGUAGE_KEY, SUPPORTED_LANGUAGE_KEYS, resolveLangKey } from '../utils/language/languages.js';

const VIDEO_URL_BUILDERS = Object.freeze({
  YouTube: (key) => ({
    directUrl: `https://www.youtube.com/watch?v=${key}`,
    embedUrl: `https://www.youtube.com/embed/${key}?rel=0`
  }),
  Vimeo: (key) => ({
    directUrl: `https://vimeo.com/${key}`,
    embedUrl: `https://player.vimeo.com/video/${key}`
  })
});

export const SUPPORTED_TRAILER_SITES = Object.freeze(Object.keys(VIDEO_URL_BUILDERS));
export const SUPPORTED_TRAILER_TYPES = Object.freeze(['Trailer', 'Teaser']);

/**
 * Trailer
 * Domain sub-object representing a formatted Trailer or Teaser video.
 */
export class Trailer {
  /**
   * @param {Object} [data={}]
   * @param {string|null} [data.id]
   * @param {string} [data.key]
   * @param {string} [data.name]
   * @param {string} [data.site]
   * @param {string} [data.type]
   * @param {boolean} [data.official=false]
   * @param {string|null} [data.language]
   * @param {string|null} [data.iso_639_1]
   * @param {string|null} [data.publishedAt]
   * @param {string|null} [data.published_at]
   * @param {string} [data.directUrl]
   * @param {string} [data.embedUrl]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.key = String(data.key || '').trim();
    this.name = data.name || '';
    this.site = data.site || '';
    this.type = data.type || 'Trailer';
    this.official = Boolean(data.official);
    this.language = data.language || data.iso_639_1 || null;
    this.publishedAt = data.publishedAt || data.published_at || null;

    const urls = VIDEO_URL_BUILDERS[this.site]?.(this.key);
    this.directUrl = data.directUrl || urls?.directUrl || '';
    this.embedUrl = data.embedUrl || urls?.embedUrl || '';
  }

  /**
   * Normalize, filter and sort TMDB video payloads (Trailer with Teaser fallback).
   * @param {Array<Object>|{ results?: Array<Object> }|null|undefined} source
   * @returns {Array<Trailer>}
   */
  static fromVideos(source) {
    const rawEntries = Array.isArray(source) ? source : (Array.isArray(source?.results) ? source.results : []);
    const seen = new Set();
    return rawEntries
      .filter((item) => item && SUPPORTED_TRAILER_SITES.includes(item.site) && SUPPORTED_TRAILER_TYPES.includes(item.type))
      .map((item) => (item instanceof Trailer ? item : new Trailer(item)))
      .filter((trailer) => {
        const key = `${trailer.site}:${trailer.key}:${trailer.language || ''}`;
        if (!trailer.key || !trailer.embedUrl || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) =>
        (a.type === 'Trailer' ? 0 : 1) - (b.type === 'Trailer' ? 0 : 1)
        || Number(b.official) - Number(a.official)
        || SUPPORTED_TRAILER_SITES.indexOf(a.site) - SUPPORTED_TRAILER_SITES.indexOf(b.site)
        || String(b.publishedAt || '').localeCompare(String(a.publishedAt || ''))
      );
  }

  /**
   * Select the best Trailer (or Teaser fallback) per video platform, preferring the requested language.
   * @param {Array<Trailer>} [trailers=[]]
   * @param {string} [lang='it']
   * @returns {Array<Trailer>}
   */
  static selectByPlatform(trailers = [], lang = DEFAULT_LANGUAGE_KEY) {
    if (!Array.isArray(trailers) || !trailers.length) return [];
    const preferredLang = resolveLangKey(lang);
    const languageOrder = [preferredLang, ...SUPPORTED_LANGUAGE_KEYS.filter((key) => key !== preferredLang)];

    return SUPPORTED_TRAILER_SITES.flatMap((site) => {
      const siteTrailers = trailers.filter((item) => item?.site === site);
      if (!siteTrailers.length) return [];
      for (const langKey of languageOrder) {
        const match = siteTrailers.find((item) => item.language && resolveLangKey(item.language) === langKey);
        if (match) return [match];
      }
      return [siteTrailers[0]];
    });
  }
}
