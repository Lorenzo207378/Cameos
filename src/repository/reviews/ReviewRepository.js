import { BaseRepository, STORES } from '../BaseRepository.js';
import { reviewBackend as defaultReviewBackend } from '../../backend/reviews/ReviewBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Review } from '../../models/Review.js';
import { MediaStats } from '../../models/MediaStats.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';

const SESSION_USER_KEY = 'session:current_user';
const reviewKey = (reviewId) => `review:${reviewId}`;
const statsKey = (targetKey) => `stats:${targetKey}`;
const userKey = (uid) => `user:${uid}`;

/**
 * ReviewRepository
 * Gestisce la persistenza e la sincronizzazione di recensioni, valutazioni, like e statistiche media.
 * Strategia: Network-First su Firestore con fallback locale su IndexedDB (`STORES.REVIEWS` e `STORES.MEDIA_STATS`).
 */
export class ReviewRepository extends BaseRepository {
  /**
   * @param {import('../../backend/reviews/ReviewBackend.js').ReviewBackend} [backend]
   * @param {import('../../storage/IndexedDBService.js').IndexedDBService} [storage]
   */
  constructor(backend = defaultReviewBackend, storage = defaultStorage) {
    super(storage);
    this.backend = backend;
  }

  /**
   * Salva le statistiche di un'opera nella cache locale IndexedDB
   * @param {MediaStats} stats
   * @returns {Promise<void>}
   */
  async _cacheStats(stats) {
    if (!stats?.targetKey) return;
    await this.storage.put(STORES.MEDIA_STATS, {
      cacheKey: statsKey(stats.targetKey),
      targetKey: stats.targetKey,
      data: { ...stats }
    });
  }

  /**
   * Converte le recensioni in record per IndexedDB
   * @param {Array<Review>} reviews
   * @returns {Array<Object>}
   */
  _reviewRecords(reviews) {
    return reviews.map((r) => ({
      cacheKey: reviewKey(r.id),
      uid: r.uid,
      targetKey: r.targetKey,
      data: { ...r }
    }));
  }

  /**
   * Aggiorna i riferimenti `reviews` nella cache locale utente dopo il commit remoto.
   * @param {string} uid
   * @param {Array<Object>} userReviews
   * @returns {Promise<void>}
   */
  async _syncLocalUserReviews(uid, userReviews) {
    if (!uid) return;
    const [localUser, session] = await Promise.all([
      this.storage.get(STORES.USERS, userKey(uid)),
      this.storage.get(STORES.USERS, SESSION_USER_KEY)
    ]);

    if (localUser?.data) {
      await this.storage.put(STORES.USERS, {
        ...localUser,
        data: { ...localUser.data, reviews: userReviews }
      });
    }
    if (session?.uid === uid && session?.data) {
      await this.storage.put(STORES.USERS, {
        ...session,
        data: { ...session.data, reviews: userReviews }
      });
    }
  }

  /**
   * Crea o aggiorna una recensione e aggiorna le cache locali dopo il commit atomico su Firestore.
   * @param {string} uid
   * @param {Object} reviewInput
   * @returns {Promise<{ review: Review, stats: MediaStats, userReviews: Array<Object> }>}
   */
  async saveReview(uid, reviewInput) {
    if (!this.isOnline()) {
      throw new Error('Connettività assente: impossibile salvare recensioni offline');
    }

    const { review, stats, userReviews } = await this.backend.saveReview({ ...reviewInput, uid });

    await Promise.all([
      this.storage.putMany(STORES.REVIEWS, this._reviewRecords([review])),
      this._cacheStats(stats),
      this._syncLocalUserReviews(uid, userReviews)
    ]);

    return { review, stats, userReviews };
  }

  /**
   * Elimina una recensione e aggiorna le cache locali dopo il commit atomico su Firestore.
   * @param {string} uid
   * @param {string} reviewId
   * @returns {Promise<{ stats: MediaStats|null, userReviews: Array<Object> }>}
   */
  async removeReview(uid, reviewId) {
    if (!this.isOnline()) {
      throw new Error('Connettività assente: impossibile eliminare recensioni offline');
    }

    const result = await this.backend.deleteReview(reviewId, uid);
    await this.storage.delete(STORES.REVIEWS, reviewKey(reviewId));

    if (!result) {
      const localUser = await this.storage.get(STORES.USERS, userKey(uid));
      const remaining = (localUser?.data?.reviews || []).filter((r) => r.id !== reviewId);
      if (localUser?.data) await this._syncLocalUserReviews(uid, remaining);
      return { stats: null, userReviews: remaining };
    }

    await Promise.all([
      this._cacheStats(result.stats),
      this._syncLocalUserReviews(uid, result.userReviews)
    ]);

    return result;
  }

  /**
   * Tutte le recensioni di un'opera multimediale (Network-First + IndexedDB Fallback)
   * @param {Object|string|number} targetInput
   * @returns {Promise<Array<Review>>}
   */
  async getMediaReviews(targetInput) {
    const target = normalizeMediaReference(targetInput);

    return this.executeWithFallback({
      context: `media_reviews:${target.targetKey}`,
      fetchRemote: () => this.backend.getMediaReviews(target),
      saveLocal: async (reviews) => {
        const stale = await this.storage.getByIndex(STORES.REVIEWS, 'targetKey', target.targetKey);
        await Promise.all(stale.map((r) => this.storage.delete(STORES.REVIEWS, r.cacheKey)));
        await this.storage.putMany(STORES.REVIEWS, this._reviewRecords(reviews));
      },
      getLocal: async () => {
        const records = await this.storage.getByIndex(STORES.REVIEWS, 'targetKey', target.targetKey);
        return records.map((r) => new Review(r.data)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }
    });
  }

  /**
   * Tutte le recensioni scritte da un utente (Network-First + IndexedDB Fallback)
   * @param {string} uid
   * @returns {Promise<Array<Review>>}
   */
  async getUserReviews(uid) {
    if (!uid) throw new Error('uid is required');

    return this.executeWithFallback({
      context: `user_reviews:${uid}`,
      fetchRemote: () => this.backend.getUserReviews(uid),
      saveLocal: async (reviews) => {
        const stale = await this.storage.getByIndex(STORES.REVIEWS, 'uid', uid);
        await Promise.all(stale.map((r) => this.storage.delete(STORES.REVIEWS, r.cacheKey)));
        await this.storage.putMany(STORES.REVIEWS, this._reviewRecords(reviews));
      },
      getLocal: async () => {
        const records = await this.storage.getByIndex(STORES.REVIEWS, 'uid', uid);
        return records.map((r) => new Review(r.data)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }
    });
  }

  /**
   * Aggiunge o rimuove il like di un utente a una recensione (richiede connettività)
   * @param {string} reviewId
   * @param {string} likerUid
   * @returns {Promise<Review>}
   */
  async toggleReviewLike(reviewId, likerUid) {
    if (!this.isOnline()) {
      throw new Error('Connettività assente: impossibile modificare i like offline');
    }

    const review = await this.backend.toggleReviewLike(reviewId, likerUid);
    await this.storage.putMany(STORES.REVIEWS, this._reviewRecords([review]));
    return review;
  }

  /**
   * Aggiunge o rimuove il like diretto di un utente a un'opera multimediale (richiede connettività)
   * @param {string} uid
   * @param {Object|string|number} targetInput
   * @returns {Promise<MediaStats>}
   */
  async toggleMediaLike(uid, targetInput) {
    if (!this.isOnline()) {
      throw new Error('Connettività assente: impossibile modificare i like offline');
    }

    const stats = await this.backend.toggleMediaLike(uid, targetInput);
    await this._cacheStats(stats);
    return stats;
  }

  /**
   * Recupera le statistiche della community di un'opera (Network-First + IndexedDB Fallback)
   * @param {Object|string|number} targetInput
   * @returns {Promise<MediaStats>}
   */
  async getMediaStats(targetInput) {
    const target = normalizeMediaReference(targetInput);

    return this.executeWithFallback({
      context: statsKey(target.targetKey),
      fetchRemote: () => this.backend.getMediaStats(target),
      saveLocal: (stats) => this._cacheStats(stats),
      getLocal: async () => {
        const cached = await this.storage.get(STORES.MEDIA_STATS, statsKey(target.targetKey));
        return new MediaStats(cached?.data || target);
      }
    });
  }

  /**
   * Sincronizza i contatori delle preferenze (watchlist, favorites, watched)
   * @param {string} uid
   * @param {Object|string|number} targetInput
   * @param {string} listName
   * @param {boolean} isAdded
   * @returns {Promise<MediaStats|null>}
   */
  async syncMediaPreference(uid, targetInput, listName, isAdded) {
    if (!this.isOnline()) return null;
    const stats = await this.backend.syncMediaPreference(uid, targetInput, listName, isAdded);
    await this._cacheStats(stats);
    return stats;
  }
}

export const reviewRepository = new ReviewRepository();
