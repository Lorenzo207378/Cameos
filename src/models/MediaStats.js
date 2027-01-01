/**
 * MediaStats
 * Domain model tracking community ratings and preference lists (watchlist, favorites, watched)
 * for a specific Movie, TV Series, Season, or Episode in Firestore (`media_stats` collection).
 */
export class MediaStats {
  /**
   * @param {Object} data
   * @param {Omit<import('../utils/media/mediaReference.js').MediaReference, 'id'>} [target=data] Standard target already resolved by the caller.
   */
  constructor(data, target = data) {
    this.targetKey = target.targetKey;
    this.mediaType = target.mediaType;
    this.mediaId = target.mediaId;
    this.seasonNumber = target.seasonNumber;
    this.episodeNumber = target.episodeNumber;

    this.favoritedBy = Array.isArray(data.favoritedBy) ? [...data.favoritedBy] : [];
    this.watchlistedBy = Array.isArray(data.watchlistedBy) ? [...data.watchlistedBy] : [];
    this.watchedBy = Array.isArray(data.watchedBy) ? [...data.watchedBy] : [];

    this.ratingCount = Number(data.ratingCount) || 0;
    this.ratingSum = Number(data.ratingSum) || 0;

    this.updatedAt = data.updatedAt || new Date().toISOString();
  }

  /** @returns {number} Average rating rounded to 2 decimals (0 when no rating exists) */
  get averageRating() {
    return this.ratingCount > 0 ? Number((this.ratingSum / this.ratingCount).toFixed(2)) : 0;
  }
}
