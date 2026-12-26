import { BaseRepository, STORES } from '../base/BaseRepository.js';
import { reviewBackend as defaultReviewBackend } from '../../backend/reviews/ReviewBackend.js';
import { indexedDBService as defaultStorage } from '../../storage/IndexedDBService.js';
import { Review } from '../../models/Review.js';
import { MediaStats } from '../../models/MediaStats.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';

const SESSION_USER_KEY = 'session:current_user';
const reviewKey = (reviewId) => `review:${reviewId}`;
const reviewRecord = (review) => ({
  cacheKey: reviewKey(review.id), uid: review.uid, targetKey: review.targetKey, data: { ...review }
});
const statsKey = (targetKey) => `stats:${targetKey}`;
const userKey = (uid) => `user:${uid}`;

/**
 * ReviewRepository
 * Gestisce le operazioni transazionali online di recensioni, valutazioni, like e statistiche
 * su Firestore, aggiornando le cache locali IndexedDB in modalità best-effort.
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
   * Salva le statistiche di un'opera nella cache locale IndexedDB.
   * @param {MediaStats|null|undefined} stats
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
   * Aggiorna i riferimenti `reviews` nella cache locale utente dopo il commit remoto.
   * @param {string} uid
   * @param {Array<Object>} userReviews
   * @returns {Promise<void>}
   */
  async _syncLocalUserReviews(uid, userReviews) {
    if (!uid) return;
    await Promise.all([userKey(uid), SESSION_USER_KEY].map(async (key) => {
      const record = await this.storage.get(STORES.USERS, key);
      if (!record?.data || (key === SESSION_USER_KEY && record.uid !== uid)) return;
      await this.storage.put(STORES.USERS, { ...record, data: { ...record.data, reviews: userReviews } });
    }));
  }

  /**
   * Crea o aggiorna una recensione e aggiorna le cache locali dopo il commit atomico su Firestore.
   * @param {string} uid
   * @param {Object} reviewInput
   * @returns {Promise<{ review: Review, stats: MediaStats, userReviews: Array<Object> }>}
   */
  async saveReview(uid, reviewInput) {
    this._requireOnline('salvare recensioni');

    const { review, stats, userReviews } = await this.backend.saveReview({ ...reviewInput, uid });

    await this._cacheBestEffort(`saveReview:${review.id}`, () => Promise.all([
      this.storage.put(STORES.REVIEWS, reviewRecord(review)),
      this._cacheStats(stats),
      this._syncLocalUserReviews(uid, userReviews)
    ]));

    return { review, stats, userReviews };
  }

  /**
   * Elimina una recensione e aggiorna le cache locali dopo il commit atomico su Firestore.
   * @param {string} uid
   * @param {string} reviewId
   * @returns {Promise<{ stats: MediaStats|null, userReviews: Array<Object> }>}
   */
  async removeReview(uid, reviewId) {
    this._requireOnline('eliminare recensioni');

    const result = await this.backend.deleteReview(reviewId, uid);
    let userReviews = result?.userReviews ?? [];

    await this._cacheBestEffort(`removeReview:${reviewId}`, async () => {
      await this.storage.delete(STORES.REVIEWS, reviewKey(reviewId));
      if (result) {
        await Promise.all([
          this._cacheStats(result.stats),
          this._syncLocalUserReviews(uid, result.userReviews)
        ]);
        return;
      }
      const localUser = await this.storage.get(STORES.USERS, userKey(uid));
      if (localUser?.data) {
        userReviews = (localUser.data.reviews || []).filter((r) => r.id !== reviewId);
        await this._syncLocalUserReviews(uid, userReviews);
      }
    });

    return { stats: result?.stats ?? null, userReviews };
  }

  /**
   * Tutte le recensioni scritte da un utente (Network-First + IndexedDB Fallback).
   * @param {string} uid
   * @returns {Promise<Array<Review>>}
   */
  async getUserReviews(uid) {
    if (!uid) throw new Error('uid is required');
    return this.executeWithFallback({
      context: `user_reviews:${uid}`,
      fetchRemote: () => this.backend.getUserReviews(uid),
      saveLocal: async (reviews) => {
        const previous = await this.storage.getByIndex(STORES.REVIEWS, 'uid', uid);
        await Promise.all(previous.map((record) => this.storage.delete(STORES.REVIEWS, record.cacheKey)));
        if (reviews.length > 0) {
          await this.storage.putMany(STORES.REVIEWS, reviews.map(reviewRecord));
        }
      },
      getLocal: async () => {
        const records = await this.storage.getByIndex(STORES.REVIEWS, 'uid', uid);
        return records.map((r) => new Review(r.data)).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }
    });
  }

  /**
   * Aggiunge o rimuove il like di un utente a una recensione (richiede connettività).
   * @param {string} reviewId
   * @param {string} likerUid
   * @returns {Promise<Review>}
   */
  async toggleReviewLike(reviewId, likerUid) {
    this._requireOnline('modificare i like');

    const review = await this.backend.toggleReviewLike(reviewId, likerUid);
    await this._cacheBestEffort(`toggleReviewLike:${reviewId}`, () => this.storage.put(STORES.REVIEWS, reviewRecord(review)));
    return review;
  }

  /**
   * Aggiunge o rimuove il like diretto di un utente a un'opera multimediale (richiede connettività).
   * @param {string} uid
   * @param {Object|string|number} targetInput
   * @returns {Promise<MediaStats>}
   */
  async toggleMediaLike(uid, targetInput) {
    this._requireOnline('modificare i like');

    const stats = await this.backend.toggleMediaLike(uid, targetInput);
    await this._cacheBestEffort(`toggleMediaLike:${stats.targetKey}`, () => this._cacheStats(stats));
    return stats;
  }

  /**
   * Recupera le statistiche della community di un'opera (Network-First + IndexedDB Fallback).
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
        return cached?.data ? new MediaStats(cached.data) : null;
      }
    });
  }

  /**
   * Sincronizza i contatori delle preferenze (watchlist, favorites, watched).
   * @param {string} uid
   * @param {Object|string|number} targetInput
   * @param {string} listName
   * @param {boolean} isAdded
   * @returns {Promise<MediaStats|null>}
   */
  async syncMediaPreference(uid, targetInput, listName, isAdded) {
    if (!this.isOnline()) return null;
    const stats = await this.backend.syncMediaPreference(uid, targetInput, listName, isAdded);
    await this._cacheBestEffort(`syncMediaPreference:${stats.targetKey}`, () => this._cacheStats(stats));
    return stats;
  }
}

export const reviewRepository = new ReviewRepository();
