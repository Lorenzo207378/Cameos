import { normalizeMediaReference } from '../utils/media/mediaReference.js';
import { normalizeTimestamp, uniqueStrings } from '../utils/formatters/itemFormatters.js';

/**
 * MediaStats
 * Domain model tracking community likes, ratings, and preference lists (watchlist, favorites, watched)
 * for a specific Movie, TV Series, Season, or Episode in Firestore (`media_stats` collection).
 */
export class MediaStats {
  /**
   * @param {Object} [data={}]
   * @param {ReturnType<typeof normalizeMediaReference>} [target] Canonical reference already resolved by the caller.
   */
  constructor(data = {}, target = normalizeMediaReference(data)) {
    this.id = target.targetKey;
    this.targetKey = target.targetKey;
    this.mediaType = target.mediaType;
    this.mediaId = target.mediaId;
    this.seasonNumber = target.seasonNumber;
    this.episodeNumber = target.episodeNumber;

    this.likedBy = uniqueStrings(data.likedBy);
    this.favoritedBy = uniqueStrings(data.favoritedBy);
    this.watchlistedBy = uniqueStrings(data.watchlistedBy);
    this.watchedBy = uniqueStrings(data.watchedBy);

    this.ratingCount = Number(data.ratingCount) || 0;
    this.ratingSum = Number(data.ratingSum) || 0;

    this.updatedAt = normalizeTimestamp(data.updatedAt) || new Date().toISOString();
  }

  /** @returns {number} Average rating rounded to 2 decimals (0 when no rating exists) */
  get averageRating() {
    return this.ratingCount > 0 ? Number((this.ratingSum / this.ratingCount).toFixed(2)) : 0;
  }
}
