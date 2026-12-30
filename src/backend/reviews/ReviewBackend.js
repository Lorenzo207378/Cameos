import { defaultDb, defaultFirestoreAdapter } from '../firestoreAdapter.js';
import { Review } from '../../models/Review.js';
import { MediaStats } from '../../models/MediaStats.js';
import { normalizeMediaReference } from '../../utils/media/mediaReference.js';
import { uniqueStrings } from '../../utils/formatters/itemFormatters.js';

const REVIEWS_COLLECTION = 'media_reviews';
const MEDIA_STATS_COLLECTION = 'media_stats';
const USERS_COLLECTION = 'users';

const STATS_FIELD_BY_LIST = {
  watchlist: 'watchlistedBy',
  favorites: 'favoritedBy',
  watched: 'watchedBy'
};

function toggleListMember(list, value, shouldBePresent) {
  return shouldBePresent
    ? uniqueStrings([...(list || []), value])
    : (list || []).filter((item) => item !== value);
}

function buildReviewId(uid, targetKey) {
  return `rev_${uid}_${String(targetKey).replace(/:/g, '_')}`;
}

/**
 * ReviewBackend
 * Ambito: Gestione remota di recensioni, valutazioni, like e statistiche aggregate dei media su Cloud Firestore.
 */
export class ReviewBackend {
  /**
   * @param {import('firebase/firestore').Firestore|null} [db]
   * @param {Object} [adapter]
   */
  constructor(db = defaultDb, adapter = defaultFirestoreAdapter) {
    this.db = db;
    this.adapter = adapter;
  }

  /**
   * Tutte le recensioni di un'opera multimediale, ordinate dalla più recente
   * @param {Object|string} targetInput
   * @returns {Promise<Array<Review>>}
   */
  async getMediaReviews(targetInput) {
    const target = normalizeMediaReference(targetInput);
    const docs = await this.adapter.queryByField(this.db, REVIEWS_COLLECTION, 'targetKey', target.targetKey);
    return docs
      .map((data) => new Review(data))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  /**
   * Scrive lo snapshot aggiornato di `media_stats` dentro la transazione corrente (senza `averageRating` derivato).
   * @param {Object} tx
   * @param {ReturnType<typeof normalizeMediaReference>} target
   * @param {Object|null} rawStats
   * @param {(stats: MediaStats) => Object} updateFn
   * @returns {MediaStats}
   */
  _applyStatsUpdate(tx, target, rawStats, updateFn) {
    const stats = new MediaStats(rawStats ?? {}, target);
    Object.assign(stats, updateFn(stats));
    stats.updatedAt = new Date().toISOString();
    tx.setDocument(MEDIA_STATS_COLLECTION, target.targetKey, { ...stats });
    return stats;
  }

  /**
   * Aggiorna atomicamente le statistiche di un'opera multimediale tramite transazione Firestore.
   * Riceve un riferimento canonico già normalizzato.
   * @param {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }} target
   * @param {(stats: MediaStats) => Object} updateFn
   * @returns {Promise<MediaStats>}
   */
  async _updateMediaStats(target, updateFn) {
    return this.adapter.runTransaction(this.db, async (tx) => {
      const rawStats = await tx.getDocument(MEDIA_STATS_COLLECTION, target.targetKey);
      return this._applyStatsUpdate(tx, target, rawStats, updateFn);
    });
  }

  /**
   * Aggiorna i riferimenti `reviews` dell'utente dentro la transazione corrente solo se il profilo esiste.
   * @param {Object} tx
   * @param {string} uid
   * @param {Object|null} userDoc
   * @param {Array<Object>} userReviews
   */
  _writeUserReviews(tx, uid, userDoc, userReviews) {
    if (!userDoc) return;
    tx.setDocument(
      USERS_COLLECTION,
      uid,
      { reviews: userReviews, updatedAt: this.adapter.timestamp() },
      { merge: true }
    );
  }

  /**
   * Recupera le statistiche aggregate di un'opera multimediale
   * @param {Object|string} targetInput
   * @returns {Promise<MediaStats>}
   */
  async getMediaStats(targetInput) {
    const target = normalizeMediaReference(targetInput);
    const raw = await this.adapter.getDocument(this.db, MEDIA_STATS_COLLECTION, target.targetKey);
    return new MediaStats(raw ?? {}, target);
  }

  /**
   * Crea o aggiorna atomicamente recensione, delta statistiche e riferimenti in `users/{uid}.reviews`.
   * @param {Object} reviewInput
   * @returns {Promise<{ review: Review, stats: MediaStats, userReviews: Array<Object> }>}
   */
  async saveReview(reviewInput) {
    if (!reviewInput?.uid) throw new Error('review.uid is required');
    Review.assertValid(reviewInput);

    const { targetKey } = normalizeMediaReference(reviewInput);
    const draft = new Review({
      ...reviewInput,
      id: buildReviewId(reviewInput.uid, targetKey),
      text: typeof reviewInput.text === 'string' ? reviewInput.text.trim() : ''
    });

    return this.adapter.runTransaction(this.db, async (tx) => {
      const [existing, rawStats, userDoc] = await Promise.all([
        tx.getDocument(REVIEWS_COLLECTION, draft.id),
        tx.getDocument(MEDIA_STATS_COLLECTION, draft.targetKey),
        tx.getDocument(USERS_COLLECTION, draft.uid)
      ]);

      const review = new Review({
        ...draft,
        mediaTitle: existing?.mediaTitle || draft.mediaTitle,
        createdAt: existing?.createdAt || draft.createdAt,
        likes: existing?.likes || draft.likes,
        updatedAt: new Date().toISOString()
      });

      const prevRating = Review.isValidRating(existing?.rating) ? Number(existing.rating) : 0;
      const nextRating = Number(review.rating);
      const reviewData = { ...review };
      const userReviews = [reviewData, ...(userDoc?.reviews || []).filter((r) => r.id !== review.id)];

      tx.setDocument(REVIEWS_COLLECTION, review.id, reviewData);
      const stats = this._applyStatsUpdate(tx, review, rawStats, (current) => {
        if (current.ratingCount === 0) return { ratingCount: 1, ratingSum: nextRating };
        return {
          ratingCount: current.ratingCount + (prevRating ? 0 : 1),
          ratingSum: Math.max(0, current.ratingSum - prevRating + nextRating)
        };
      });
      this._writeUserReviews(tx, review.uid, userDoc, userReviews);

      return { review, stats, userReviews };
    });
  }

  /**
   * Elimina atomicamente una recensione, aggiorna le statistiche per delta e rimuove il riferimento da `users/{uid}.reviews`.
   * @param {string} reviewId
   * @param {string} actingUid
   * @returns {Promise<{ stats: MediaStats, userReviews: Array<Object> }|null>}
   */
  async deleteReview(reviewId, actingUid) {
    if (!reviewId) throw new Error('reviewId is required');
    if (!actingUid) throw new Error('actingUid is required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const existingRaw = await tx.getDocument(REVIEWS_COLLECTION, reviewId);
      if (!existingRaw) return null;

      const existing = new Review(existingRaw);
      if (actingUid !== existing.uid) {
        throw new Error('Only the author can delete a review');
      }

      const [rawStats, userDoc] = await Promise.all([
        tx.getDocument(MEDIA_STATS_COLLECTION, existing.targetKey),
        tx.getDocument(USERS_COLLECTION, actingUid)
      ]);

      const prevRating = Review.isValidRating(existing.rating) ? Number(existing.rating) : 0;
      const userReviews = (userDoc?.reviews || []).filter((r) => r.id !== reviewId);

      tx.deleteDocument(REVIEWS_COLLECTION, reviewId);
      const stats = this._applyStatsUpdate(tx, existing, rawStats, (current) => {
        const ratingCount = Math.max(0, current.ratingCount - (prevRating ? 1 : 0));
        return {
          ratingCount,
          ratingSum: ratingCount === 0 ? 0 : Math.max(0, current.ratingSum - prevRating)
        };
      });
      this._writeUserReviews(tx, actingUid, userDoc, userReviews);

      return { stats, userReviews };
    });
  }

  /**
   * Aggiunge o rimuove atomicamente il like di un utente ad una specifica recensione.
   * @param {string} reviewId
   * @param {string} likerUid
   * @returns {Promise<Review>}
   */
  async toggleReviewLike(reviewId, likerUid) {
    if (!reviewId || !likerUid) throw new Error('reviewId and likerUid are required');

    return this.adapter.runTransaction(this.db, async (tx) => {
      const raw = await tx.getDocument(REVIEWS_COLLECTION, reviewId);
      if (!raw) throw new Error(`Review "${reviewId}" not found`);

      const review = new Review(raw);
      const isLiking = !review.likes.includes(likerUid);
      const updatedLikes = toggleListMember(review.likes, likerUid, isLiking);

      const updated = new Review({
        ...review,
        likes: updatedLikes,
        updatedAt: new Date().toISOString()
      });

      tx.setDocument(
        REVIEWS_COLLECTION,
        updated.id,
        { likes: updatedLikes, updatedAt: updated.updatedAt },
        { merge: true }
      );

      return updated;
    });
  }

  /**
   * Sincronizza i contatori dell'opera multimediale quando un utente aggiunge/rimuove
   * l'opera dalle proprie preferenze (watchlist, favorites, watched)
   * @param {string} uid
   * @param {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }} target
   * @param {string} listName
   * @param {boolean} isAdded
   * @returns {Promise<MediaStats>}
   */
  async syncMediaPreference(uid, target, listName, isAdded) {
    const statsField = STATS_FIELD_BY_LIST[listName];
    if (!statsField) throw new Error(`Unknown preference list "${listName}"`);

    return this._updateMediaStats(target, (stats) => ({
      [statsField]: toggleListMember(stats[statsField], uid, isAdded)
    }));
  }
}

export const reviewBackend = new ReviewBackend();
