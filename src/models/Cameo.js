import { IMAGE_PLACEHOLDERS, resolveImageUrl } from '../utils/dom/imageUtils.js';
import { mergeCharacterRoles, UNCREDITED_REGEX, stripUncredited } from '../utils/formatters/personFormatters.js';

/**
 * Cameo
 * Domain model representing a special guest appearance in a TV series, season, episode, or movie.
 */
export class Cameo {
  /**
   * @param {Object} [data={}]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.name = data.name || '';
    const character = String(data.character || '');
    this.isUncredited = typeof data.isUncredited === 'boolean'
      ? data.isUncredited
      : UNCREDITED_REGEX.test(character);
    this.character = mergeCharacterRoles(...character.split('/').map(stripUncredited));
    this.profileUrl = typeof data.profileUrl === 'string' ? data.profileUrl : null;
    this.popularity = Number(data.popularity) || 0;
    this.order = data.order !== undefined ? data.order : null;
    this.episodeCount = data.episodeCount ?? null;
    this.mediaType = data.mediaType || null;
    this.mediaTitle = data.mediaTitle || null;
    this.mediaId = data.mediaId || null;

    // Properties for career cameos / credits representation
    this.title = data.title || null;
    this.releaseDate = data.releaseDate || null;
    this.firstAirDate = data.firstAirDate || null;
    this.posterUrl = typeof data.posterUrl === 'string' ? data.posterUrl : null;
    this.voteAverage = Number(data.voteAverage) || 0;
    this.roles = data.roles || [];
    this.genreIds = data.genreIds || [];
  }

  /** @returns {string} */
  getProfileUrl() {
    return resolveImageUrl(this.profileUrl, IMAGE_PLACEHOLDERS.PROFILE);
  }

  /** @returns {string} */
  getPosterUrl() {
    return resolveImageUrl(this.posterUrl, IMAGE_PLACEHOLDERS.POSTER);
  }
}
