import { BaseViewModel } from '../base/BaseViewModel.js';
import { reviewRepository as defaultReviewRepository } from '../../repository/reviews/ReviewRepository.js';

/**
 * ReviewViewModel
 * ViewModel MVVM per salvataggio, rimozione e like delle recensioni.
 * Le recensioni dell'utente vivono già dentro `users/{uid}.reviews` (idratate da `UserViewModel`).
 */
export class ReviewViewModel extends BaseViewModel {
  /** @type {import('../../repository/reviews/ReviewRepository.js').ReviewRepository} */
  repository;

  /**
   * @param {import('../../repository/reviews/ReviewRepository.js').ReviewRepository} [repository]
   * @param {Object} [options={}]
   */
  constructor(repository = defaultReviewRepository, options = {}) {
    super({}, options);
    this.repository = repository;
  }

  /**
   * Salva o aggiorna una recensione; validazione e normalizzazione avvengono nel backend dentro `runAsync`.
   * @param {string} uid
   * @param {Object} reviewInput
   * @returns {Promise<{ review: import('../../models/Review.js').Review, stats: import('../../models/MediaStats.js').MediaStats, userReviews: Array<Object> }|null>}
   */
  saveReview = (uid, reviewInput) => {
    const targetKey = reviewInput?.targetKey
      || `${reviewInput?.mediaType}:${reviewInput?.mediaId}:${reviewInput?.seasonNumber ?? ''}:${reviewInput?.episodeNumber ?? ''}`;
    return this.runAsync(
      `saveReview:${targetKey}`,
      () => this.repository.saveReview(uid, reviewInput)
    );
  };

  /**
   * Elimina una recensione.
   * @param {string} uid
   * @param {string} reviewId
   * @returns {Promise<{ stats: import('../../models/MediaStats.js').MediaStats|null, userReviews: Array<Object> }|null>}
   */
  removeReview = (uid, reviewId) => this.runAsync(
    `removeReview:${reviewId}`,
    () => this.repository.removeReview(uid, reviewId)
  );

  /**
   * Aggiunge o rimuove il like di un utente ad una recensione.
   * @param {string} reviewId
   * @param {string} likerUid
   * @returns {Promise<import('../../models/Review.js').Review|null>}
   */
  toggleReviewLike = (reviewId, likerUid) => this.runAsync(
    `toggleReviewLike:${reviewId}`,
    () => this.repository.toggleReviewLike(reviewId, likerUid)
  );
}
