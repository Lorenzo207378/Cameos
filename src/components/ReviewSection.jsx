import PropTypes from 'prop-types';
import { useState, useId, useRef, useEffect } from 'react';
import { Modal, Button } from 'react-bootstrap';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useReviewViewModel } from '../viewmodel/useViewModel.js';
import { Review } from '../models/Review.js';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import CountUp from './reactbits/CountUp/CountUp.jsx';
import '../css/common/text.css';
import '../css/components/reviewSection.css';

/**
 * ReviewSection
 * Lista scrollabile di recensioni utente + modale interattiva per scrivere nuove recensioni e voti.
 *
 * @param {Object} props
 * @param {Array<import('../models/Review.js').Review|Object>} [props.initialReviews=[]]
 * @param {string} [props.targetKey]
 * @param {boolean} [props.isModalOpen=false]
 * @param {Function} [props.onCloseModal]
 * @param {string} [props.title]
 */
export default function ReviewSection({
  initialReviews = [],
  targetKey = 'movie:299534',
  isModalOpen = false,
  onCloseModal,
  title
}) {
  const { user, userProfile } = useAuth();
  const { t, langKey, formatTranslation } = useTranslation();
  const reviewVm = useReviewViewModel();
  const commentInputId = useId();

  const sectionTitle = title || t('reviews.sectionTitle');
  const [reviews, setReviews] = useState(initialReviews);
  const [prevSync, setPrevSync] = useState({ targetKey, initialReviews });
  const [internalModalOpen, setInternalModalOpen] = useState(false);

  // Form state
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sectionError, setSectionError] = useState('');
  const [submitError, setSubmitError] = useState('');

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  if (prevSync.targetKey !== targetKey || prevSync.initialReviews !== initialReviews) {
    setPrevSync({ targetKey, initialReviews });
    setReviews(initialReviews);
    setSectionError('');
    setSubmitError('');
  }

  const modalShown = isModalOpen || internalModalOpen;
  const closeModal = () => {
    if (onCloseModal) onCloseModal();
    setInternalModalOpen(false);
    setRating(5);
    setHoverRating(0);
    setSubmitError('');
  };

  const handleLikeReview = async (reviewId) => {
    setSectionError('');
    let previousReview = null;
    setReviews((prev) =>
      prev.map((r) => {
        if (r.id === reviewId) {
          previousReview = r;
          const currentLikes = r.likes || [];
          const currentUid = user?.uid || 'guest_user';
          const hasLiked = currentLikes.includes(currentUid);
          const updatedLikes = hasLiked
            ? currentLikes.filter((uid) => uid !== currentUid)
            : [...currentLikes, currentUid];
          return new Review({ ...r, likes: updatedLikes });
        }
        return r;
      })
    );

    if (user?.uid) {
      try {
        await reviewVm.toggleReviewLike(reviewId, user.uid);
      } catch {
        if (mountedRef.current) {
          if (previousReview) {
            setReviews((prev) => prev.map((r) => (r.id === reviewId ? previousReview : r)));
          }
          setSectionError(t('reviews.likeError'));
        }
      }
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setSubmitError('');
    const authorName = userProfile?.username || user?.displayName || t('reviews.reviewerBadge');
    const authorUid = user?.uid || `guest_${Date.now()}`;

    const newReview = new Review({
      id: `rev_${authorUid}_${Date.now()}`,
      uid: authorUid,
      username: authorName,
      userPhotoURL: user?.photoURL || null,
      targetKey,
      rating,
      text: commentText.trim(),
      likes: [],
      createdAt: new Date().toISOString()
    });

    setReviews((prev) => [newReview, ...prev]);

    if (user?.uid) {
      const saved = await reviewVm.saveReview(user.uid, {
        targetKey,
        rating,
        text: commentText.trim()
      });
      if (!saved) {
        if (mountedRef.current) {
          setReviews((prev) => prev.filter((r) => r.id !== newReview.id));
          setSubmitError(t('reviews.submitError'));
          setIsSubmitting(false);
        }
        return;
      }
    }

    if (mountedRef.current) {
      setCommentText('');
      setIsSubmitting(false);
      closeModal();
    }
  };

  return (
    <section className="review-section">
      <div className="review-section-header d-flex justify-content-between align-items-center mb-3 mb-md-4 flex-nowrap">
        <div className="d-flex align-items-center gap-2 min-w-0 review-section-title-group">
          <i className="bi bi-chat-square-quote-fill text-success fs-5 flex-shrink-0"></i>
          <h3 className="fw-bold text-white mb-0 review-section-title text-truncate">{sectionTitle}</h3>
          <span className="badge bg-dark border border-secondary border-opacity-50 text-white-50 ms-1 flex-shrink-0 review-section-counter">
            <CountUp to={reviews.length} duration={1.2} delay={0.15} trigger="view" />
          </span>
        </div>

        <button
          type="button"
          onClick={() => setInternalModalOpen(true)}
          className="btn btn-sm btn-outline-success rounded-pill fw-semibold d-inline-flex align-items-center justify-content-center shadow-sm flex-shrink-0 review-write-btn"
          aria-label={t('reviews.writeReviewBtn')}
          title={t('reviews.writeReviewBtn')}
        >
          <i className="bi bi-pencil-square flex-shrink-0"></i>
          <span className="review-write-btn-text">{t('reviews.writeReviewBtn')}</span>
        </button>
      </div>

      {sectionError && (
        <p className="text-danger small mb-2" role="alert">{sectionError}</p>
      )}

      {reviews.length === 0 ? (
        <div className="glass-card rounded-4 p-3 p-md-4 text-center text-white-50">
          <i className="bi bi-chat-dots fs-2 mb-2 d-block text-secondary"></i>
          <p className="mb-0 review-empty-notice">{t('reviews.noReviewsNotice')}</p>
        </div>
      ) : (
        <div className="d-flex gap-2 gap-md-3 overflow-x-auto pb-3 scrollbar-none review-track">
          {reviews.map(/** @returns {import('react').JSX.Element} */ (rev) => {
            const isLikedByMe = (rev.likes || []).includes(user?.uid || '');
            const revLikes = rev.likes || [];
            const dateStr = rev.createdAt ? new Date(rev.createdAt).toLocaleDateString(langKey) : '';

            return (
              <div
                key={rev.id}
                className="glass-card rounded-4 p-3 flex-shrink-0 d-flex flex-column justify-content-between shadow-sm review-card"
              >
                <div>
                  <div className="review-card-heading d-flex justify-content-between align-items-center mb-2">
                    <div className="d-flex align-items-center gap-2 min-w-0">
                      <div
                        className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center shadow-sm review-author-avatar"
                      >
                        {rev.username ? rev.username.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div className="review-author text-truncate min-w-0">
                        <div className="fw-semibold text-truncate text-white review-author-name">{rev.username || t('nav.user')}</div>
                        <div className="text-white-50 review-date">{dateStr}</div>
                      </div>
                    </div>

                    <div className="text-warning small text-nowrap ms-2 flex-shrink-0">
                      {Array.from({ length: 5 }, /** @returns {import('react').JSX.Element} */ (_, i) => (
                        <i
                          key={i}
                          className={`bi ${i < (rev.rating || 5) ? 'bi-star-fill text-warning' : 'bi-star text-secondary'}`}
                        ></i>
                      ))}
                    </div>
                  </div>

                  <p className="text-white-50 mb-3 fst-italic review-text">
                    "{rev.text}"
                  </p>
                </div>

                <div className="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-25 text-white-50 small">
                  <button
                    type="button"
                    onClick={() => handleLikeReview(rev.id)}
                    className={`btn btn-sm btn-link text-decoration-none p-0 d-flex align-items-center gap-1 review-like-btn ${isLikedByMe ? 'is-liked' : ''}`}
                  >
                    <i className={`bi ${isLikedByMe ? 'bi-heart-fill text-danger' : 'bi-heart'}`}></i>
                    <span>{formatTranslation(t('reviews.likesCount'), { count: revLikes.length })}</span>
                  </button>

                  <span className="badge bg-dark text-white-50 border border-secondary border-opacity-25 px-2 py-1 review-badge-verified">
                    {t('reviews.verifiedReview')}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MODALE SCRIVI RECENSIONE */}
      <Modal show={modalShown} onHide={closeModal} centered data-bs-theme="dark">
        <form onSubmit={handleSubmitReview}>
          <Modal.Header closeButton className="border-secondary border-opacity-25">
            <Modal.Title className="h5 fw-bold text-white d-flex align-items-center gap-2">
              <i className="bi bi-star-fill text-warning"></i> {t('reviews.modalTitle')}
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            <div className="mb-3 text-center">
              <span className="form-label text-white-50 small d-block mb-2">{t('reviews.yourRating')}</span>
              <div
                className="d-flex justify-content-center gap-2 fs-3 text-warning"
                role="radiogroup"
                aria-label={t('reviews.yourRating')}
              >
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    className="review-star-btn"
                    aria-label={formatTranslation(t('reviews.starsCount'), { count: star })}
                    aria-pressed={rating === star}
                    onMouseEnter={() => setHoverRating(star)}
                    onMouseLeave={() => setHoverRating(0)}
                    onClick={() => setRating(star)}
                  >
                    <i
                      className={`bi ${
                        star <= (hoverRating || rating) ? 'bi-star-fill' : 'bi-star'
                      }`}
                      aria-hidden="true"
                    ></i>
                  </button>
                ))}
              </div>
              <small className="text-warning fw-semibold mt-1 d-block">{formatTranslation(t('reviews.starsCount'), { count: rating })}</small>
            </div>

            <div className="mb-3">
              <label htmlFor={commentInputId} className="form-label text-white fw-semibold small">{t('reviews.yourComment')}</label>
              <textarea
                id={commentInputId}
                className="form-control"
                rows="4"
                placeholder={t('reviews.commentPlaceholder')}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                required
              />
            </div>

            {submitError && (
              <p className="text-danger small mb-0" role="alert">{submitError}</p>
            )}
          </Modal.Body>

          <Modal.Footer className="border-secondary border-opacity-25">
            <Button variant="outline-secondary" onClick={closeModal} className="rounded-pill px-4">
              {t('reviews.cancelBtn')}
            </Button>
            <Button
              variant="success"
              type="submit"
              disabled={isSubmitting || !commentText.trim()}
              className="rounded-pill px-4 fw-bold"
            >
              {isSubmitting ? t('reviews.publishing') : t('reviews.publishBtn')}
            </Button>
          </Modal.Footer>
        </form>
      </Modal>
    </section>
  );
}

ReviewSection.propTypes = {
  initialReviews: PropTypes.array,
  targetKey: PropTypes.string,
  isModalOpen: PropTypes.bool,
  onCloseModal: PropTypes.func,
  title: PropTypes.string
};
