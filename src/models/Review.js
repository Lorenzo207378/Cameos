import { normalizeMediaReference } from '../utils/media/mediaReference.js';
import { normalizeTimestamp, uniqueStrings } from '../utils/formatters/itemFormatters.js';

/**
 * Review
 * Domain model representing a user's rating and optional review for a media target.
 */
export class Review {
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
   * Validate that a review carries a supported one-to-five half-star rating.
   * @param {Object} review
   */
  static assertValid(review) {
    if (!Review.isValidRating(review.rating)) {
      throw new Error('A rating from 1 to 5 in half-star increments is required');
    }
  }

  /**
   * @param {Object} [data={}]
   */
  constructor(data = {}) {
    const target = normalizeMediaReference(data);

    this.id = data.id || null;
    this.uid = data.uid || null;
    this.username = data.username || null;

    this.targetKey = target.targetKey;
    this.mediaType = target.mediaType;
    this.mediaId = target.mediaId;
    this.seasonNumber = target.seasonNumber;
    this.episodeNumber = target.episodeNumber;
    this.mediaTitle = typeof data.mediaTitle === 'string' ? data.mediaTitle.trim() : '';

    this.rating = data.rating !== undefined && data.rating !== null ? Number(data.rating) : null;
    this.text = typeof data.text === 'string' ? data.text : '';
    this.likes = uniqueStrings(data.likes);

    this.createdAt = normalizeTimestamp(data.createdAt) || new Date().toISOString();
    this.updatedAt = normalizeTimestamp(data.updatedAt) || this.createdAt;
  }
}
