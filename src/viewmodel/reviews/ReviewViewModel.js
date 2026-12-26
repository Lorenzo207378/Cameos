import { BaseViewModel } from '../base/BaseViewModel.js';
import { reviewRepository as defaultReviewRepository } from '../../repository/reviews/ReviewRepository.js';
import { normalizeMediaReference } from '../../models/utils/modelUtils.js';
import { Review } from '../../models/Review.js';

/**
 * @typedef {Object} ReviewViewModelState
 * @property {Array<import('../../models/Review.js').Review>} userReviews
 * @property {string|null} userReviewsUid
 * @property {boolean} userReviewsLoading
 * @property {string|null} userReviewsError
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
        userReviews: [],
        userReviewsUid: null,
        userReviewsLoading: false,
        userReviewsError: null
      },
      options
    );
    this.repository = repository;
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
    Review.assertValid(reviewInput);
    const { targetKey } = normalizeMediaReference(reviewInput);
    return this.runAsync(
      `saveReview:${targetKey}`,
      () => this.repository.saveReview(uid, reviewInput),
      ({ review }) => this.state.userReviewsUid === review.uid
        ? { userReviews: [review, ...this.state.userReviews.filter((r) => r.id !== review.id)] }
        : {}
    );
  };

  /**
   * Elimina una recensione
   * @param {string} uid
   * @param {string} reviewId
   * @returns {Promise<{ stats: import('../../models/MediaStats.js').MediaStats|null, userReviews: Array<Object> }|null>}
   */
  removeReview = (uid, reviewId) => {
    return this.runAsync(
      `removeReview:${reviewId}`,
      () => this.repository.removeReview(uid, reviewId),
      () => this.state.userReviewsUid === uid
        ? { userReviews: this.state.userReviews.filter((r) => r.id !== reviewId) }
        : {}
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
      (updated) => this.state.userReviewsUid === updated.uid
        ? { userReviews: this.state.userReviews.map((r) => r.id === updated.id ? updated : r) }
        : {}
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
      () => this.repository.toggleMediaLike(uid, targetInput)
    );
  };
}
