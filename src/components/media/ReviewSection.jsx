import PropTypes from 'prop-types';
import { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dropdown, Modal } from 'react-bootstrap';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useNetwork } from '../../contexts/NetworkContext.jsx';
import { useReviewViewModel } from '../../viewmodel/useViewModel.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { buildMediaReference, createMediaReference } from '../../utils/media/mediaReference.js';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { formatDate } from '../../utils/formatters/itemFormatters.js';
import CountUp from '../reactbits/CountUp/CountUp.jsx';
import ConfirmDialog from '../ConfirmDialog.jsx';
import '../../css/common/text.css';
import '../../css/components/reviewSection.css';

// Restituisce la classe icona Bootstrap per la stella (piena, mezza o vuota).
function getStarIcon(value, star) {
  if (value >= star) return 'bi-star-fill';
  if (value >= star - 0.5) return 'bi-star-half';
  return 'bi-star';
}

// Restituisce l'etichetta stagione/episodio per recensioni aggregate nella pagina serie TV.
function formatReviewTargetLabel(review, parentMediaType, t, formatTranslation) {
  if (parentMediaType !== 'tv') return null;
  if (review.mediaType === 'episode') {
    return `${formatTranslation(t('detail.seasonLabel'), { number: review.seasonNumber })} - ${formatTranslation(t('detail.episodeLabel'), { number: review.episodeNumber })}`;
  }
  if (review.mediaType === 'season') {
    return formatTranslation(t('detail.seasonLabel'), { number: review.seasonNumber });
  }
  return null;
}

// Ricava il riferimento effettivo (serie, stagione o episodio) dalla selezione nel modale.
function resolveReviewTarget(baseRef, season, episode) {
  if (baseRef.mediaType !== 'tv' || !season) return baseRef;
  if (!episode) return buildMediaReference('season', baseRef.mediaId, season);
  return buildMediaReference('episode', baseRef.mediaId, season, episode);
}

/**
 * Sezione recensioni e voti della community collegata a ReviewViewModel.
 * @param {Object} props
 * @param {Object} props.media
 * @param {(force?: boolean) => *} props.onRefresh
 * @param {string} [props.mediaTitle]
 * @param {string} [props.title]
 * @param {boolean} [props.collapsible=false]
 * @param {string} [props.className='']
 */
export default function ReviewSection({
  media,
  onRefresh,
  mediaTitle,
  title,
  collapsible = false,
  className = ''
}) {
  const { user, userProfile, syncProfileReviews } = useAuth();
  const { isOffline } = useNetwork();
  const { t, normalizedLang, formatTranslation } = useTranslation();
  const mediaRef = createMediaReference(media);
  const { targetKey } = mediaRef;
  const reviews = media.reviews ?? [];
  const reviewsLoadError = media.reviews === null;
  const [isReviewsLoading, setReviewsLoading] = useState(false);
  const {
    saveReview,
    removeReview,
    toggleReviewLike
  } = useReviewViewModel();
  const commentInputId = useId();
  const seasonSelectId = useId();
  const episodeSelectId = useId();
  const [modalOpen, setModalOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(true);
  const [targetState, setTargetState] = useState({ season: '', episode: '', locked: false });
  const [rating, setRating] = useState(/** @type {number|null} */ (null));
  const [hoverRating, setHoverRating] = useState(0);
  const [commentText, setCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reviewToDelete, setReviewToDelete] = useState(/** @type {Object|null} */ (null));
  const [errorState, setErrorState] = useState({ targetKey: '', message: '' });
  const [submitError, setSubmitError] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const sectionError = errorState.targetKey === targetKey ? errorState.message : '';
  const setSectionError = (message) => setErrorState({ targetKey, message });

  const isTvSeries = mediaRef.mediaType === 'tv';
  const seasonsCount = isTvSeries ? Number(media.numberOfSeasons) || 0 : 0;
  const selectedSeasonEpisodes = targetState.season
    ? Number(media.seasons?.find((s) => Number(s.seasonNumber) === Number(targetState.season))?.episodeCount) || 0
    : 0;
  const effectiveRef = resolveReviewTarget(mediaRef, targetState.season, targetState.episode);

  const sectionTitle = title || t('reviews.sectionTitle');
  const ownReview = !isTvSeries
    ? reviews.find((review) => review.uid === user?.uid && review.targetKey === targetKey)
    : null;

  const prefillForTarget = (season, episode, locked = false) => {
    const ref = resolveReviewTarget(mediaRef, season, episode);
    const existing = reviews.find((review) => review.uid === user?.uid && review.targetKey === ref.targetKey);
    setTargetState({ season, episode, locked });
    setRating(existing?.rating ?? null);
    setCommentText(existing?.text || '');
    setSubmitError('');
  };

  const closeModal = () => {
    setModalOpen(false);
    setTargetState({ season: '', episode: '', locked: false });
    setRating(null);
    setHoverRating(0);
    setCommentText('');
    setSubmitError('');
  };

  /** @param {Object|null} [review=null] */
  const openModal = (review = null) => {
    const season = review?.mediaType === 'season' || review?.mediaType === 'episode' ? String(review.seasonNumber) : '';
    const episode = review?.mediaType === 'episode' ? String(review.episodeNumber) : '';
    prefillForTarget(season, episode, Boolean(isTvSeries && review));
    setModalOpen(true);
  };

  const handleRetry = async () => {
    setReviewsLoading(true);
    await onRefresh(true);
    if (mountedRef.current) setReviewsLoading(false);
  };

  const handleLikeReview = async (reviewId) => {
    if (!user?.uid) return;
    if (isOffline) {
      setSectionError(t('reviews.offlineError'));
      return;
    }
    setSectionError('');
    const updated = await toggleReviewLike(reviewId, user.uid);
    if (!mountedRef.current) return;
    if (updated) void onRefresh();
    else setSectionError(t('reviews.likeError'));
  };

  const handleDeleteClick = (review) => {
    if (!user?.uid || !review?.id || isDeleting || isSubmitting) return;
    if (isOffline) {
      setSectionError(t('reviews.offlineError'));
      return;
    }
    setReviewToDelete(review);
  };

  const handleConfirmDeleteReview = async () => {
    const targetReview = reviewToDelete;
    setReviewToDelete(null);
    if (!user?.uid || !targetReview?.id || isDeleting || isSubmitting) return;
    if (isOffline) {
      setSectionError(t('reviews.offlineError'));
      return;
    }

    setIsDeleting(true);
    setSectionError('');
    setSubmitError('');
    const deleted = await removeReview(user.uid, targetReview.id);
    if (!deleted) {
      if (mountedRef.current) {
        setSectionError(t('common.error'));
        setIsDeleting(false);
      }
      return;
    }

    syncProfileReviews?.(deleted.stats ? deleted.userReviews : null, targetReview.id, user.uid);
    if (!mountedRef.current) return;
    void onRefresh();
    setIsDeleting(false);
    closeModal();
  };

  const handleSubmitReview = async (event) => {
    event.preventDefault();
    if (!user?.uid || rating === null || isSubmitting) return;
    if (isOffline) {
      setSubmitError(t('reviews.offlineError'));
      return;
    }

    setIsSubmitting(true);
    setSubmitError('');
    const resolvedMediaTitle = mediaTitle
      || media?.originalTitle
      || media?.originalName
      || media?.title
      || media?.name
      || '';
    const saved = await saveReview(user.uid, {
      ...effectiveRef,
      mediaTitle: resolvedMediaTitle,
      rating,
      text: commentText.trim(),
      username: userProfile?.username || user.displayName || t('nav.user')
    });

    if (!saved) {
      if (mountedRef.current) {
        setSubmitError(t('reviews.submitError'));
        setIsSubmitting(false);
      }
      return;
    }

    syncProfileReviews?.(saved.userReviews, null, user.uid);
    if (!mountedRef.current) return;
    void onRefresh();
    setIsSubmitting(false);
    closeModal();
  };

  return (
    <section className={`review-section${className ? ` ${className}` : ''}`}>
      <div className="review-section-header d-flex justify-content-between align-items-center mb-3 mb-md-4 flex-nowrap">
        <div className="d-flex align-items-center gap-2 min-w-0 review-section-title-group">
          {collapsible && (
            <button
              type="button"
              onClick={() => setIsExpanded((expanded) => !expanded)}
              className="review-section-toggle"
              aria-expanded={isExpanded}
              aria-label={isExpanded ? t('detail.collapse') : t('detail.expand')}
            >
              <i className={`bi ${isExpanded ? 'bi-chevron-down' : 'bi-chevron-right'}`} aria-hidden="true" />
            </button>
          )}
          <i className="bi bi-chat-square-quote-fill text-success fs-5 flex-shrink-0" aria-hidden="true"></i>
          <h3 className="fw-bold text-white mb-0 review-section-title text-truncate">{sectionTitle}</h3>
          <span className="badge bg-dark border border-secondary border-opacity-50 text-white-50 ms-1 flex-shrink-0 review-section-counter">
            <CountUp to={reviews.length} duration={1.2} delay={0.15} trigger="view" />
          </span>
        </div>

        {user?.uid ? (
          <div className="d-inline-flex align-items-center gap-2 flex-shrink-0 ms-auto">
            {ownReview && (
              <button
                type="button"
                onClick={() => handleDeleteClick(ownReview)}
                disabled={isReviewsLoading || isDeleting || isSubmitting}
                className="btn btn-sm btn-outline-danger rounded-pill fw-semibold d-inline-flex align-items-center justify-content-center shadow-sm flex-shrink-0 review-write-btn"
                aria-label={t('reviews.delete')}
                title={t('reviews.delete')}
              >
                <i className="bi bi-trash3 flex-shrink-0" aria-hidden="true"></i>
                <span className="review-write-btn-text">{t('reviews.delete')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => openModal()}
              disabled={isReviewsLoading || isDeleting}
              className="btn btn-sm btn-outline-success rounded-pill fw-semibold d-inline-flex align-items-center justify-content-center shadow-sm flex-shrink-0 review-write-btn"
              aria-label={ownReview ? t('reviews.edit') : t('reviews.writeReviewBtn')}
              title={ownReview ? t('reviews.edit') : t('reviews.writeReviewBtn')}
            >
              <i className="bi bi-pencil-square flex-shrink-0" aria-hidden="true"></i>
              <span className="review-write-btn-text">{ownReview ? t('reviews.edit') : t('reviews.writeReviewBtn')}</span>
            </button>
          </div>
        ) : (
          <Link
            to={APP_ROUTES.login}
            className="btn btn-sm btn-outline-success rounded-pill fw-semibold flex-shrink-0 review-login-link"
          >
            {t('reviews.loginToRate')}
          </Link>
        )}
      </div>

      {isExpanded && (
        <>
          {(sectionError || reviewsLoadError) && (
            <div className="d-flex align-items-center gap-2 text-danger small mb-2" role="alert">
              <span>{sectionError || t('reviews.loadError')}</span>
              {reviewsLoadError && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  disabled={isReviewsLoading}
                  onClick={handleRetry}
                >
                  {t('common.retry')}
                </button>
              )}
            </div>
          )}

          {isReviewsLoading && reviews.length === 0 ? (
            <div className="glass-card rounded-4 p-3 p-md-4 text-center text-white-50 review-state-card" role="status">
              <div className="d-inline-flex align-items-center justify-content-center">
                <span className="spinner-border spinner-border-sm text-success me-2" aria-hidden="true" />
                {t('common.loading')}
              </div>
            </div>
          ) : reviewsLoadError ? null : reviews.length === 0 ? (
            <div className="glass-card rounded-4 p-3 p-md-4 text-center text-white-50 review-state-card">
              <i className="bi bi-chat-dots fs-2 mb-2 d-block text-secondary" aria-hidden="true"></i>
              <p className="mb-0 review-empty-notice">{t('reviews.noReviewsNotice')}</p>
            </div>
          ) : (
            <div className="d-flex gap-2 gap-md-3 overflow-x-auto pb-3 scrollbar-none review-track">
              {reviews.map(/** @returns {import('react').JSX.Element} */ (review) => {
                const isLikedByMe = (review.likes || []).includes(user?.uid || '');
                const reviewLikes = review.likes || [];
                const dateStr = review.createdAt
                  ? formatDate(review.createdAt, normalizedLang, { day: '2-digit', month: '2-digit', year: 'numeric' })
                  : '';
                const targetLabel = formatReviewTargetLabel(review, mediaRef.mediaType, t, formatTranslation);

                return (
                  <article
                    key={review.id}
                    className="glass-card rounded-4 p-3 flex-shrink-0 d-flex flex-column justify-content-between shadow-sm review-card"
                  >
                    <div className="min-w-0">
                      <div className="review-card-heading d-flex justify-content-between align-items-start gap-2 mb-2">
                        <div className="d-flex align-items-center gap-2 min-w-0 review-card-author-group">
                          <div className="rounded-circle bg-success text-white fw-bold d-flex align-items-center justify-content-center shadow-sm review-author-avatar">
                            {review.username ? review.username.charAt(0).toUpperCase() : 'U'}
                          </div>
                          <div className="review-author min-w-0">
                            <div className="fw-semibold text-single-line review-author-name">{review.username || t('nav.user')}</div>
                            {dateStr && <div className="review-date">{dateStr}</div>}
                          </div>
                        </div>

                        <div className="review-card-rating text-nowrap flex-shrink-0" aria-label={formatTranslation(t('reviews.starsCount'), { count: review.rating })}>
                          {Array.from({ length: 5 }, /** @returns {import('react').JSX.Element} */ (_, index) => {
                            const starValue = index + 1;
                            const icon = getStarIcon(review.rating, starValue);
                            return <i key={starValue} className={`bi ${icon} ${icon === 'bi-star' ? 'review-star-empty' : 'review-star-filled'}`} aria-hidden="true"></i>;
                          })}
                          <span className="review-card-rating-value">{review.rating}/5</span>
                        </div>
                      </div>

                      {targetLabel && (
                        <span className="badge rounded-pill review-target-badge mb-2">
                          {targetLabel}
                        </span>
                      )}

                      {review.text && <p className="mb-3 review-text text-lines">{review.text}</p>}
                    </div>

                    <div className="d-flex justify-content-between align-items-center gap-2 pt-2 review-card-footer">
                      <button
                        type="button"
                        onClick={() => void handleLikeReview(review.id)}
                        disabled={!user?.uid || isReviewsLoading}
                        className={`btn btn-sm p-0 d-inline-flex align-items-center gap-1 review-like-btn${isLikedByMe ? ' is-liked' : ''}`}
                        aria-label={formatTranslation(t('reviews.likesCount'), { count: reviewLikes.length })}
                      >
                        <i className={`bi ${isLikedByMe ? 'bi-heart-fill' : 'bi-heart'}`} aria-hidden="true"></i>
                        <span>{formatTranslation(t('reviews.likesCount'), { count: reviewLikes.length })}</span>
                      </button>

                      <div className="d-inline-flex align-items-center gap-2">
                        {isTvSeries && user?.uid === review.uid && (
                          <>
                            <button
                              type="button"
                              onClick={() => openModal(review)}
                              disabled={isReviewsLoading || isDeleting}
                              className="btn btn-sm p-0 border-0 text-white-50"
                              aria-label={t('reviews.edit')}
                              title={t('reviews.edit')}
                            >
                              <i className="bi bi-pencil-square" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteClick(review)}
                              disabled={isReviewsLoading || isDeleting || isSubmitting}
                              className="btn btn-sm p-0 border-0 text-danger"
                              aria-label={t('reviews.delete')}
                              title={t('reviews.delete')}
                            >
                              <i className="bi bi-trash3" aria-hidden="true" />
                            </button>
                          </>
                        )}
                        <span className="badge rounded-pill review-badge-verified">
                          {t('reviews.verifiedReview')}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <Modal show={modalOpen} onHide={closeModal} centered data-bs-theme="dark">
        <form onSubmit={handleSubmitReview}>
          <Modal.Header closeButton className="border-secondary border-opacity-25">
            <Modal.Title className="h5 fw-bold text-white d-flex align-items-center gap-2">
              <i className="bi bi-star-fill text-warning" aria-hidden="true"></i> {t('reviews.modalTitle')}
            </Modal.Title>
          </Modal.Header>

          <Modal.Body>
            {isTvSeries && seasonsCount > 0 && (
              <div className="row g-2 mb-3">
                <div className="col-6">
                  <label htmlFor={seasonSelectId} className="form-label text-white-50 small mb-1">
                    {t('detail.season')}
                  </label>
                  <Dropdown className="w-100">
                    <Dropdown.Toggle
                      id={seasonSelectId}
                      variant="dark"
                      size="sm"
                      disabled={targetState.locked}
                      className="w-100 d-flex align-items-center justify-content-between border border-secondary border-opacity-50 text-truncate"
                    >
                      <span className="text-truncate">
                        {targetState.season
                          ? formatTranslation(t('detail.seasonLabel'), { number: targetState.season })
                          : t('reviews.entireSeries')}
                      </span>
                    </Dropdown.Toggle>
                    <Dropdown.Menu variant="dark" className="w-100 overflow-y-auto review-target-menu">
                      <Dropdown.Item
                        as="button"
                        type="button"
                        active={!targetState.season}
                        onClick={() => prefillForTarget('', '', false)}
                      >
                        {t('reviews.entireSeries')}
                      </Dropdown.Item>
                      {Array.from({ length: seasonsCount }, (_, index) => index + 1).map((num) => (
                        <Dropdown.Item
                          key={num}
                          as="button"
                          type="button"
                          active={targetState.season === String(num)}
                          onClick={() => prefillForTarget(String(num), '', false)}
                        >
                          {formatTranslation(t('detail.seasonLabel'), { number: num })}
                        </Dropdown.Item>
                      ))}
                    </Dropdown.Menu>
                  </Dropdown>
                </div>
                <div className="col-6">
                  <label htmlFor={episodeSelectId} className="form-label text-white-50 small mb-1">
                    {t('detail.episode')}
                  </label>
                  <Dropdown className="w-100">
                    <Dropdown.Toggle
                      id={episodeSelectId}
                      variant="dark"
                      size="sm"
                      disabled={targetState.locked || !targetState.season || selectedSeasonEpisodes === 0}
                      className="w-100 d-flex align-items-center justify-content-between border border-secondary border-opacity-50 text-truncate"
                    >
                      <span className="text-truncate">
                        {targetState.episode
                          ? formatTranslation(t('detail.episodeLabel'), { number: targetState.episode })
                          : t('reviews.entireSeason')}
                      </span>
                    </Dropdown.Toggle>
                    <Dropdown.Menu variant="dark" className="w-100 overflow-y-auto review-target-menu">
                      <Dropdown.Item
                        as="button"
                        type="button"
                        active={!targetState.episode}
                        onClick={() => prefillForTarget(targetState.season, '', false)}
                      >
                        {t('reviews.entireSeason')}
                      </Dropdown.Item>
                      {Array.from({ length: selectedSeasonEpisodes }, (_, index) => index + 1).map((num) => (
                        <Dropdown.Item
                          key={num}
                          as="button"
                          type="button"
                          active={targetState.episode === String(num)}
                          onClick={() => prefillForTarget(targetState.season, String(num), false)}
                        >
                          {formatTranslation(t('detail.episodeLabel'), { number: num })}
                        </Dropdown.Item>
                      ))}
                    </Dropdown.Menu>
                  </Dropdown>
                </div>
              </div>
            )}

            <div className="mb-3 text-center">
              <span className="form-label text-white-50 small d-block mb-2">{t('reviews.yourRating')}</span>
              <div className="d-flex justify-content-center gap-2 fs-3 text-warning" role="group" aria-label={t('reviews.yourRating')}>
                {[1, 2, 3, 4, 5].map(/** @returns {import('react').JSX.Element} */ (star) => {
                  const icon = getStarIcon(hoverRating || rating || 0, star);
                  return (
                    <button
                      key={star}
                      type="button"
                      className="review-star-btn"
                      aria-label={`${formatTranslation(t('reviews.starsCount'), { count: star })}; ${t('reviews.halfStarHint')}`}
                      aria-pressed={rating === star || (star > 1 && rating === star - 0.5)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      onClick={() => {
                        setHoverRating(0);
                        setRating((prev) => (star > 1 && prev === star ? star - 0.5 : star));
                      }}
                      onKeyDown={(event) => {
                        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
                        event.preventDefault();
                        const nextRating = (rating ?? star) + (event.key === 'ArrowRight' ? 0.5 : -0.5);
                        setRating(Math.max(1, Math.min(5, nextRating)));
                      }}
                    >
                      <i className={`bi ${icon}`} aria-hidden="true"></i>
                    </button>
                  );
                })}
              </div>
              <small className="text-warning fw-semibold mt-1 d-block">
                {rating === null
                  ? t('reviews.ratingRequired')
                  : formatTranslation(t('reviews.starsCount'), { count: rating })}
              </small>
            </div>

            <div className="mb-3">
              <label htmlFor={commentInputId} className="form-label text-white fw-semibold small">{t('reviews.yourComment')}</label>
              <textarea
                id={commentInputId}
                className="form-control"
                rows={4}
                placeholder={t('reviews.commentOptionalPlaceholder')}
                value={commentText}
                onChange={(event) => setCommentText(event.target.value)}
              />
            </div>

            {submitError && <p className="text-danger small mb-0" role="alert">{submitError}</p>}
          </Modal.Body>

          <Modal.Footer className="border-secondary border-opacity-25">
            <button type="button" onClick={closeModal} className="btn btn-outline-secondary rounded-pill px-4">
              {t('reviews.cancelBtn')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting || rating === null}
              className="btn btn-success rounded-pill px-4 fw-bold"
            >
              {isSubmitting ? t('reviews.publishing') : t('reviews.publishBtn')}
            </button>
          </Modal.Footer>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(reviewToDelete)}
        message={t('reviews.deleteConfirm')}
        onConfirm={() => void handleConfirmDeleteReview()}
        onCancel={() => setReviewToDelete(null)}
      />
    </section>
  );
}

ReviewSection.propTypes = {
  media: PropTypes.object.isRequired,
  onRefresh: PropTypes.func.isRequired,
  mediaTitle: PropTypes.string,
  title: PropTypes.string,
  collapsible: PropTypes.bool,
  className: PropTypes.string
};
