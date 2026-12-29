import PropTypes from 'prop-types';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { formatDate } from '../../utils/formatters/itemFormatters.js';
import { filterByMediaType } from '../../utils/media/mediaLabels.js';
import ProfileMediaFilter from './ProfileMediaFilter.jsx';
import '../../css/common/mediaIconButton.css';

const REVIEWS_PAGE_SIZE = 20;

/**
 * Resolve title, optional green season/episode subtitle, and detail route directly from a Review record.
 * @param {any} review
 * @param {(key: string) => string} t
 * @param {(template: string, params: Record<string, any>) => string} formatTranslation
 * @returns {{ title: string, subtitle: string|null, to: string|null }}
 */
function resolveReviewPresentation(review, t, formatTranslation) {
  const mediaType = review?.mediaType || 'movie';
  const mediaId = review?.mediaId;
  const title = review?.mediaTitle || review?.targetKey || '';

  if (mediaType === 'season' || mediaType === 'episode') {
    const seasonNumber = review?.seasonNumber;
    const episodeNumber = review?.episodeNumber;
    const hasSeason = seasonNumber !== null && seasonNumber !== undefined;
    const hasEpisode = mediaType === 'episode' && episodeNumber !== null && episodeNumber !== undefined;
    const subtitleParts = [
      hasSeason ? formatTranslation(t('detail.seasonLabel'), { number: seasonNumber }) : null,
      hasEpisode ? formatTranslation(t('detail.episodeLabel'), { number: episodeNumber }) : null
    ].filter(Boolean);
    const to = !mediaId
      ? null
      : mediaType === 'episode'
        ? (hasSeason && hasEpisode ? APP_ROUTES.episode(mediaId, seasonNumber, episodeNumber) : null)
        : APP_ROUTES.seriesOf(mediaId, seasonNumber);

    return {
      title,
      subtitle: subtitleParts.length > 0 ? subtitleParts.join(' - ') : null,
      to
    };
  }

  return {
    title,
    subtitle: null,
    to: mediaId ? (mediaType === 'tv' ? APP_ROUTES.seriesOf(mediaId) : APP_ROUTES.movie(mediaId)) : null
  };
}

/**
 * ProfileReviewsList
 * Colonna o pagina scrollabile delle recensioni pubblicate dall'utente.
 * Opera in completa autonomia sui record `Review` salvati su Firestore (0 chiamate TMDB).
 * @param {Object} props
 * @param {Array<Object>} [props.reviews=[]]
 * @param {boolean} [props.loading=false]
 * @param {boolean} [props.isCollapsed=false]
 * @param {string|null} [props.error=null]
 * @param {() => void} [props.onRetry]
 * @param {() => void} [props.onToggleCollapse]
 * @returns {import('react').ReactElement}
 */
export default function ProfileReviewsList({
  reviews = [],
  loading = false,
  isCollapsed = false,
  error = null,
  onRetry = undefined,
  onToggleCollapse = undefined
}) {
  const { t, normalizedLang, formatTranslation } = useTranslation();
  const [mediaTypeFilter, setMediaTypeFilter] = useState(/** @type {'all'|'movie'|'tv'|'season'|'episode'} */ ('all'));
  const [visibleCount, setVisibleCount] = useState(REVIEWS_PAGE_SIZE);

  const sortedReviews = useMemo(
    () => [...reviews].sort((a, b) => String(b?.createdAt || '').localeCompare(String(a?.createdAt || ''))),
    [reviews]
  );
  const filteredReviews = useMemo(
    () => filterByMediaType(sortedReviews, mediaTypeFilter),
    [sortedReviews, mediaTypeFilter]
  );
  const visibleReviews = filteredReviews.slice(0, visibleCount);
  const hasMore = visibleCount < filteredReviews.length;

  /** @param {'all'|'movie'|'tv'|'season'|'episode'} nextFilter */
  const handleFilterChange = (nextFilter) => {
    setMediaTypeFilter(nextFilter);
    setVisibleCount(REVIEWS_PAGE_SIZE);
  };

  return (
    <aside className="profile-reviews-panel d-flex flex-column w-100 h-100">
      <div className="profile-reviews-header d-flex align-items-center gap-2 flex-shrink-0 pb-2 mb-2">
        <i className="bi bi-chat-square-text-fill text-success flex-shrink-0" aria-hidden="true" />
        <h2 className="profile-reviews-title text-single-line mb-0">{t('profile.reviewsHeading')}</h2>
        <span className="profile-reviews-counter flex-shrink-0">({filteredReviews.length})</span>
        <div className="ms-auto d-flex align-items-center gap-1 flex-shrink-0">
          <ProfileMediaFilter showAll value={mediaTypeFilter} onChange={handleFilterChange} />
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              className="media-icon-button profile-reviews-collapse-btn flex-shrink-0"
              aria-expanded={!isCollapsed}
              aria-label={t('detail.collapse')}
              title={t('detail.collapse')}
            >
              <i className="bi bi-chevron-right text-white" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className="profile-reviews-scroll-list scrollbar-none">
        {error && reviews.length === 0 && !loading ? (
          <div className="profile-reviews-state py-4 px-3 text-center text-danger" role="alert">
            <p className="mb-2 profile-state-text">{error}</p>
            {onRetry && (
              <button type="button" className="btn btn-outline-success btn-sm rounded-pill" onClick={onRetry}>
                {t('common.retry')}
              </button>
            )}
          </div>
        ) : loading && reviews.length === 0 ? (
          <div className="profile-reviews-state py-4 px-3 text-center text-white-50" role="status">
            <span className="spinner-border spinner-border-sm text-success me-2" aria-hidden="true" />
            <span className="profile-state-text">{t('common.loading')}</span>
          </div>
        ) : visibleReviews.length === 0 ? (
          <div className="profile-reviews-state py-4 px-3 text-center text-white-50">
            <i className="bi bi-chat-square text-secondary d-block mb-2 fs-4" aria-hidden="true" />
            <p className="mb-0 profile-state-text">
              {t(mediaTypeFilter !== 'all' && reviews.length > 0 ? 'profile.noFilteredMedia' : 'profile.noReviewsYet')}
            </p>
          </div>
        ) : (
          <div className="d-flex flex-column gap-3">
            {visibleReviews.map(/** @returns {import('react').JSX.Element} */ (review, index) => {
              const { title, subtitle, to } = resolveReviewPresentation(review, t, formatTranslation);
              const dateLabel = review?.createdAt
                ? formatDate(review.createdAt, normalizedLang, { day: '2-digit', month: '2-digit', year: 'numeric' })
                : null;

              return (
                <article
                  key={review?.id || review?.targetKey || index}
                  className={`profile-review-card glass-card rounded-4 p-3 position-relative${to ? ' profile-review-card--clickable' : ''}`}
                >
                  <div className="d-flex align-items-start justify-content-between gap-2 mb-1">
                    <div className="min-w-0">
                      <h3 className="profile-review-card-title text-single-line mb-0">
                        {to ? (
                          <Link to={to} className="stretched-link text-decoration-none profile-review-card-link">
                            {title}
                          </Link>
                        ) : (
                          title
                        )}
                      </h3>
                      {subtitle && (
                        <div className="profile-review-card-subtitle text-single-line">{subtitle}</div>
                      )}
                    </div>
                    {review?.rating !== null && review?.rating !== undefined && (
                      <span className="badge rounded-pill review-rating-badge flex-shrink-0">
                        <i className="bi bi-star-fill me-1" aria-hidden="true" />
                        {review.rating}/5
                      </span>
                    )}
                  </div>
                  {review?.text && (
                    <p className="profile-review-card-text text-lines mb-0">{review.text}</p>
                  )}
                  {dateLabel && (
                    <div className="profile-review-card-date mt-2">{dateLabel}</div>
                  )}
                </article>
              );
            })}

            {hasMore && (
              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + REVIEWS_PAGE_SIZE)}
                  className="btn btn-outline-success btn-sm rounded-pill px-4 fw-semibold"
                >
                  {t('common.loadMore')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

ProfileReviewsList.propTypes = {
  reviews: PropTypes.array,
  loading: PropTypes.bool,
  isCollapsed: PropTypes.bool,
  error: PropTypes.string,
  onRetry: PropTypes.func,
  onToggleCollapse: PropTypes.func
};
