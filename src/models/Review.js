import { normalizeMediaReference, normalizeTimestamp, uniqueStrings } from './utils/modelUtils.js';

/**
 * Review
 * Domain model representing a user's rating and optional review for a media target.
 * Stores only the media target identifiers (`targetKey`, `mediaType`, `mediaId`, `seasonNumber`, `episodeNumber`)
 * rather than the full media object.
 */
export class Review {
  /**
   * Check whether a media type can receive a community rating.
   * @param {string} mediaType
   * @returns {boolean}
   */
  static isSupportedMediaType(mediaType) {
    return ['movie', 'tv', 'series', 'season', 'episode'].includes(mediaType);
  }

  /**
   * Check whether a rating uses the supported one-to-five half-star scale.
   * @param {*} value
   * @returns {boolean}
   */
  static isValidRating(value) {
    const rating = Number(value);
    return Number.isFinite(rating) && rating >= 1 && rating <= 5 && Number.isInteger(rating * 2);
  }

  /**
   * Validate explicit media types before normalization defaults unknown types to movie.
   * @param {Object} review
   */
  static assertValid(review) {
    const types = [review.mediaType, review.media_type];
    for (const key of [review.targetKey, review.id]) {
      if (typeof key === 'string' && key.includes(':')) types.push(key.split(':')[0]);
    }
    if (types.some((type) => type !== null && type !== undefined && !Review.isSupportedMediaType(type))) {
      throw new Error('Ratings are supported for movies, TV series, seasons, and episodes');
    }
    if (!Review.isValidRating(review.rating)) {
      throw new Error('A rating from 1 to 5 in half-star increments is required');
    }
  }

  /**
   * Build deterministic review ID: one review per user and media target
   * @param {string} uid
   * @param {string} targetKey
   * @returns {string}
   */
  static buildId(uid, targetKey) {
    return `rev_${uid}_${String(targetKey).replace(/:/g, '_')}`;
  }

  /**
   * @param {Object} [data={}]
   */
  constructor(data = {}) {
    const target = normalizeMediaReference(data);

    this.uid = data.uid || null;
    this.username = data.username || null;
    this.userPhotoURL = data.userPhotoURL || null;

    this.targetKey = target.targetKey;
    this.mediaType = target.mediaType;
    this.mediaId = target.mediaId;
    this.seasonNumber = target.seasonNumber;
    this.episodeNumber = target.episodeNumber;

    this.id = data.id && !String(data.id).includes(':') ? data.id : Review.buildId(this.uid, this.targetKey);
    this.rating = data.rating !== undefined && data.rating !== null ? Number(data.rating) : null;
    this.text = typeof data.text === 'string' ? data.text : '';
    this.likes = uniqueStrings(data.likes);

    this.createdAt = normalizeTimestamp(data.createdAt) || new Date().toISOString();
    this.updatedAt = normalizeTimestamp(data.updatedAt) || this.createdAt;
  }

  /**
   * Number of users who liked this review
   * @returns {number}
   */
  get likesCount() {
    return this.likes.length;
  }

  /**
   * Return lightweight reference object suitable for storing inside `User.reviews`
   * @returns {Object}
   */
  toUserReference() {
    return {
      id: this.id,
      targetKey: this.targetKey,
      mediaType: this.mediaType,
      mediaId: this.mediaId,
      seasonNumber: this.seasonNumber,
      episodeNumber: this.episodeNumber,
      rating: this.rating
    };
  }

  /**
   * Convert Review instance into a plain serializable object for Firestore / IndexedDB
   * @returns {Object}
   */
  toPlainObject() {
    return {
      ...this.toUserReference(),
      uid: this.uid,
      username: this.username,
      userPhotoURL: this.userPhotoURL,
      text: this.text,
      likes: [...this.likes],
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  }
}
