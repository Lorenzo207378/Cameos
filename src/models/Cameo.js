import { IMAGE_PLACEHOLDERS, resolveImageUrl, UNCREDITED_REGEX, stripUncredited } from './utils/modelUtils.js';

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
    const description = data.role || data.description || data.overview || '';
    const rawRole = `${data.character || ''} ${description}`;
    this.isUncredited = typeof data.isUncredited === 'boolean'
      ? data.isUncredited
      : Boolean(data.uncredited || UNCREDITED_REGEX.test(rawRole));
    this.character = stripUncredited(data.character || '');
    this.role = stripUncredited(description) || null;
    this.profileUrl = typeof data.profileUrl === 'string' ? data.profileUrl : null;
    this.popularity = Number(data.popularity) || 0;
    this.cameoBadge = data.cameoBadge || data.badge || null;
    this.isVoiceActor = Boolean(data.isVoiceActor);
    this.isCameoHighlight = data.isCameoHighlight ?? true;
    this.order = data.order !== undefined ? data.order : null;
    this.episodeCount = data.episodeCount ?? data.total_episode_count ?? null;
    this.mediaType = data.mediaType || null;
    this.mediaTitle = data.mediaTitle || data.title || data.name || null;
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
