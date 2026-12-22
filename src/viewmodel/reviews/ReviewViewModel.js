import { BaseViewModel } from '../base/BaseViewModel.js';
import { reviewRepository as defaultReviewRepository } from '../../repository/reviews/ReviewRepository.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';
import { Review } from '../../models/Review.js';

/**
 * @typedef {Object} ReviewViewModelState
 * @property {string|null} mediaTargetKey
 * @property {Array<import('../../models/Review.js').Review>} mediaReviews
 * @property {Record<string, Array<import('../../models/Review.js').Review>>} mediaReviewsByTarget
 * @property {Record<string, boolean>} mediaReviewsLoadingByTarget
 * @property {Record<string, string|null>} mediaReviewsErrorByTarget
 * @property {Array<import('../../models/Review.js').Review>} userReviews
 * @property {string|null} userReviewsUid
 * @property {boolean} userReviewsLoading
 * @property {string|null} userReviewsError
 * @property {import('../../models/MediaStats.js').MediaStats|null} currentMediaStats
 * @property {Record<string, import('../../models/MediaStats.js').MediaStats>} mediaStatsByTarget
 * @property {boolean} loading
 * @property {string|null} error
 * @property {boolean} isOffline
 * @property {string} language
 */

/**
 * ReviewViewModel
 * ViewModel MVVM per la gestione e la visualizzazione di recensioni, valutazioni, like e statistiche media.
 */
export class ReviewViewModel extends BaseViewModel {
  /** @type {import('../../repository/reviews/ReviewRepository.js').ReviewRepository} */
  repository;

  /**
   * @param {import('../../repository/reviews/ReviewRepository.js').ReviewRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultReviewRepository, options = {}) {
    super(
      {
        mediaTargetKey: null,
        mediaReviews: [],
        mediaReviewsByTarget: {},
        mediaReviewsLoadingByTarget: {},
        mediaReviewsErrorByTarget: {},
        userReviews: [],
        userReviewsUid: null,
        userReviewsLoading: false,
        userReviewsError: null,
        currentMediaStats: null,
        mediaStatsByTarget: {}
      },
      options
    );
    this.repository = repository;
    /** @type {Map<string, Promise<import('../../models/MediaStats.js').MediaStats|null>>} */
    this._inFlightStats = new Map();
    this._latestUserReviewsRequest = 0;
  }

  /**
   * Convenience getter for typed state
   * @override
   * @returns {ReviewViewModelState}
   */
  get state() {
    return /** @type {ReviewViewModelState} */ (super.state);
  }

  /**
   * Carica recensioni e statistiche di un contenuto multimediale
   * @param {Object|string|number} targetInput
   * @returns {Promise<Object|null>}
   */
  loadMediaFeedback = async (targetInput) => {
    const { targetKey } = normalizeMediaReference(targetInput);
    const opKey = `loadMediaFeedback:${targetKey}`;
    const expectedSeq = (this._requestCounters.get(opKey) || 0) + 1;
    /** @type {string|null} */
    let requestError = null;

    this.setState({
      mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: true },
      mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: null }
    });

    const result = await this.runAsync(
      opKey,
      async () => {
        try {
          const [mediaReviews, currentMediaStats] = await Promise.all(/** @type {Promise<any>[]} */ ([
            this.repository.getMediaReviews(targetInput),
            this.repository.getMediaStats(targetInput)
          ]));
          return { mediaReviews, currentMediaStats, mediaTargetKey: targetKey };
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      ({ mediaReviews, currentMediaStats }) => ({
        mediaTargetKey: targetKey,
        mediaReviews,
        currentMediaStats,
        mediaReviewsByTarget: { ...this.state.mediaReviewsByTarget, [targetKey]: mediaReviews },
        mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: false },
        mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: null },
        mediaStatsByTarget: { ...this.state.mediaStatsByTarget, [targetKey]: currentMediaStats }
      })
    );

    if (result === null && this._requestCounters.get(opKey) === expectedSeq) {
      this.setState({
        mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: false },
        mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: requestError }
      });
    }

    return result;
  };

  /**
   * Carica le recensioni di un contenuto senza richiedere o azzerare le statistiche di altri target.
   * @param {Object|string|number} targetInput
   * @returns {Promise<Array<import('../../models/Review.js').Review>|null>}
   */
  loadMediaReviews = async (targetInput) => {
    const { targetKey } = normalizeMediaReference(targetInput);
    const opKey = `loadMediaReviews:${targetKey}`;
    const expectedSeq = (this._requestCounters.get(opKey) || 0) + 1;
    /** @type {string|null} */
    let requestError = null;

    this.setState({
      mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: true },
      mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: null }
    });

    const reviews = await this.runAsync(
      opKey,
      async () => {
        try {
          return await this.repository.getMediaReviews(targetInput);
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (mediaReviews) => ({
        mediaTargetKey: targetKey,
        mediaReviews,
        mediaReviewsByTarget: { ...this.state.mediaReviewsByTarget, [targetKey]: mediaReviews },
        mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: false },
        mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: null }
      })
    );

    if (reviews === null && this._requestCounters.get(opKey) === expectedSeq) {
      this.setState({
        mediaReviewsLoadingByTarget: { ...this.state.mediaReviewsLoadingByTarget, [targetKey]: false },
        mediaReviewsErrorByTarget: { ...this.state.mediaReviewsErrorByTarget, [targetKey]: requestError }
      });
    }

    return reviews;
  };

  /**
   * Carica le statistiche community (`MediaStats`) di un'opera tramite Repository -> Backend
   * @param {Object|string|number} targetInput
   * @returns {Promise<import('../../models/MediaStats.js').MediaStats|null>}
   */
  loadMediaStats = (targetInput) => {
    if (!targetInput) return Promise.resolve(null);
    const { targetKey } = normalizeMediaReference(targetInput);
    const inFlight = this._inFlightStats.get(targetKey);
    if (inFlight) {
      return inFlight;
    }

    const request = this.runAsync(
      `loadMediaStats:${targetKey}`,
      async () => {
        const currentMediaStats = await this.repository.getMediaStats(targetInput);
        return { mediaTargetKey: targetKey, currentMediaStats };
      },
      ({ currentMediaStats }) => ({
        mediaTargetKey: targetKey,
        currentMediaStats,
        mediaStatsByTarget: { ...this.state.mediaStatsByTarget, [targetKey]: currentMediaStats }
      })
    ).then((res) => res?.currentMediaStats ?? null)
      .finally(() => {
        if (this._inFlightStats.get(targetKey) === request) {
          this._inFlightStats.delete(targetKey);
        }
      });

    this._inFlightStats.set(targetKey, request);
    return request;
  };

  /**
   * Carica tutte le recensioni scritte da uno specifico utente
   * @param {string} uid
   * @returns {Promise<Array<import('../../models/Review.js').Review>|null>}
   */
  loadUserReviews = async (uid) => {
    if (!uid) {
      this._latestUserReviewsRequest += 1;
      this.setState({ userReviews: [], userReviewsUid: null, userReviewsLoading: false, userReviewsError: null });
      return [];
    }

    const requestToken = ++this._latestUserReviewsRequest;
    /** @type {string|null} */
    let requestError = null;
    this.setState({
      ...(this.state.userReviewsUid !== uid ? { userReviews: [], userReviewsUid: uid } : {}),
      userReviewsLoading: true,
      userReviewsError: null
    });

    const userReviews = await this.runAsync(
      'loadUserReviews',
      async () => {
        try {
          return await this.repository.getUserReviews(uid);
        } catch (err) {
          requestError = err instanceof Error ? err.message : String(err);
          throw err;
        }
      },
      (reviews) => ({
        userReviews: reviews,
        userReviewsUid: uid,
        userReviewsLoading: false,
        userReviewsError: null
      })
    );

    if (userReviews === null && this._latestUserReviewsRequest === requestToken) {
      this.setState({ userReviewsLoading: false, userReviewsError: requestError });
    }

    return userReviews;
  };

  /**
   * Salva una recensione/valutazione per l'opera
   * @param {string} uid
   * @param {Object} reviewInput
   * @returns {Promise<Object|null>}
   */
  saveReview = (uid, reviewInput) => {
    const draft = new Review(reviewInput);
    if (!Review.isSupportedMediaType(draft.mediaType)) {
      throw new Error('Ratings are supported for movies, TV series, seasons, and episodes');
    }
    if (!Review.isValidRating(draft.rating)) {
      throw new Error('A rating from 1 to 5 in half-star increments is required');
    }
    return this.runAsync(
      `saveReview:${draft.targetKey}`,
      () => this.repository.saveReview(uid, reviewInput),
      ({ review, stats }) => {
        const existingForTarget = this.state.mediaReviewsByTarget[review.targetKey] || [];
        const nextForTarget = [review, ...existingForTarget.filter((r) => r.id !== review.id)];
        const isCurrent = !this.state.mediaTargetKey || review.targetKey === this.state.mediaTargetKey;
        return {
          userReviews: [review, ...this.state.userReviews.filter((r) => r.id !== review.id)],
          mediaReviewsByTarget: { ...this.state.mediaReviewsByTarget, [review.targetKey]: nextForTarget },
          mediaStatsByTarget: { ...this.state.mediaStatsByTarget, [review.targetKey]: stats },
          ...(isCurrent && {
            mediaTargetKey: review.targetKey,
            mediaReviews: nextForTarget,
            currentMediaStats: stats
          })
        };
      }
    );
  };

  /**
   * Elimina una recensione
   * @param {string} uid
   * @param {string} reviewId
   * @returns {Promise<import('../../models/MediaStats.js').MediaStats|null>}
   */
  removeReview = (uid, reviewId) => {
    return this.runAsync(
      `removeReview:${reviewId}`,
      async () => {
        const res = await this.repository.removeReview(uid, reviewId);
        return res.stats;
      },
      (stats) => {
        const nextByTarget = Object.fromEntries(
          Object.entries(this.state.mediaReviewsByTarget).map(([key, list]) => [
            key,
            list.filter((r) => r.id !== reviewId)
          ])
        );
        return {
          userReviews: this.state.userReviews.filter((r) => r.id !== reviewId),
          mediaReviews: this.state.mediaReviews.filter((r) => r.id !== reviewId),
          mediaReviewsByTarget: nextByTarget,
          ...(stats && {
            mediaStatsByTarget: { ...this.state.mediaStatsByTarget, [stats.targetKey]: stats },
            ...(stats.targetKey === this.state.mediaTargetKey ? { currentMediaStats: stats } : {})
          })
        };
      }
    );
  };

  /**
   * Aggiunge o rimuove il like di un utente ad una recensione
   * @param {string} reviewId
   * @param {string} likerUid
   * @returns {Promise<Object|null>}
   */
  toggleReviewLike = (reviewId, likerUid) => {
    return this.runAsync(
      `toggleReviewLike:${reviewId}`,
      () => this.repository.toggleReviewLike(reviewId, likerUid),
      (updated) => {
        const targetList = this.state.mediaReviewsByTarget[updated.targetKey];
        return {
          mediaReviews: this.state.mediaReviews.map((r) => (r.id === updated.id ? updated : r)),
          ...(targetList && {
            mediaReviewsByTarget: {
              ...this.state.mediaReviewsByTarget,
              [updated.targetKey]: targetList.map((r) => (r.id === updated.id ? updated : r))
            }
          })
        };
      }
    );
  };

  /**
   * Aggiunge o rimuove il like diretto ad un'opera multimediale
   * @param {string} uid
   * @param {Object|string|number} targetInput
   * @returns {Promise<Object|null>}
   */
  toggleMediaLike = (uid, targetInput) => {
    const { targetKey } = normalizeMediaReference(targetInput);
    return this.runAsync(
      `toggleMediaLike:${targetKey}`,
      () => this.repository.toggleMediaLike(uid, targetInput),
      (stats) => ({
        mediaTargetKey: stats.targetKey,
        currentMediaStats: stats,
        mediaStatsByTarget: { ...this.state.mediaStatsByTarget, [stats.targetKey]: stats }
      })
    );
  };
}
