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
    if (!review.targetKey) throw new Error('review.targetKey is required');
    if (!Review.isValidRating(review.rating)) {
      throw new Error('A rating from 1 to 5 in half-star increments is required');
    }
  }

  /**
   * @param {Object} data Review with its standard media reference.
   */
  constructor(data) {
    this.id = data.id || null;
    this.uid = data.uid || null;
    this.username = data.username || null;

    this.targetKey = data.targetKey;
    this.mediaType = data.mediaType;
    this.mediaId = data.mediaId;
    this.seasonNumber = data.seasonNumber;
    this.episodeNumber = data.episodeNumber;
    this.mediaTitle = typeof data.mediaTitle === 'string' ? data.mediaTitle.trim() : '';

    this.rating = data.rating !== undefined && data.rating !== null ? Number(data.rating) : null;
    this.text = typeof data.text === 'string' ? data.text : '';
    this.likes = Array.isArray(data.likes) ? [...data.likes] : [];

    this.createdAt = data.createdAt || new Date().toISOString();
    this.updatedAt = data.updatedAt || this.createdAt;
  }
}
