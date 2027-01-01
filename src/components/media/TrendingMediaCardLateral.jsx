import PropTypes from 'prop-types';
import { useTranslation } from '../../contexts/LanguageContext.jsx';

// Anteprima laterale di un contenuto nello slider dei trend.
export default function TrendingMediaCardLateral({
  media,
  rank,
  side,
  animationClass = '',
  onSelect
}) {
  const { t, formatTranslation } = useTranslation();

  if (!media) return null;

  const isLeft = side === 'left';
  const actionIcon = isLeft ? 'bi-arrow-left-circle-fill' : 'bi-arrow-right-circle-fill';
  const sideClass = isLeft ? 'trending-card-left' : 'trending-card-right';
  const ariaLabel = isLeft
    ? formatTranslation(t('slider.prevTitleAria'), { title: media.title })
    : formatTranslation(t('slider.nextTitleAria'), { title: media.title });

  return (
    <button
      type="button"
      className={`trending-card-side ${sideClass} ${animationClass}`.trim()}
      onClick={onSelect}
      aria-label={ariaLabel}
    >
      <span
        className={`trending-side-backdrop d-block ${media.backdropSrc ? 'has-backdrop' : ''}`.trim()}
        style={media.backdropSrc ? { '--card-backdrop-img': `url("${media.backdropSrc}")` } : undefined}
        aria-hidden="true"
      />

      <span className="trending-side-content d-flex flex-column justify-content-between h-100">
        <span className="trending-side-top d-flex flex-column align-items-start min-w-0">
          <span className="d-flex flex-wrap gap-2 align-items-center mb-2">
            <span className="badge rounded-pill bg-dark bg-opacity-75 text-white-50 border border-secondary border-opacity-25 trending-side-badge">
              <i className="bi bi-fire text-warning" aria-hidden="true" /> #{rank}
            </span>
            {media.rating > 0 && (
              <span className="badge rounded-pill bg-warning bg-opacity-75 text-dark trending-side-badge d-flex align-items-center gap-1">
                <i className="bi bi-star-fill" aria-hidden="true" /> {media.rating.toFixed(1)}
              </span>
            )}
            {media.extraBadge && (
              <span className="badge rounded-pill bg-dark bg-opacity-75 text-white-50 border border-secondary border-opacity-25 trending-side-badge">
                {media.extraBadge}
              </span>
            )}
          </span>

          <span className="trending-side-title mb-1">{media.title}</span>
          <span className="trending-side-snippet">{media.overviewSnippet}</span>
        </span>

        <span className="trending-side-action d-inline-flex align-items-center gap-1 mt-2">
          {isLeft && <i className={`bi ${actionIcon}`} aria-hidden="true" />}
          {t('slider.clickToView')}
          {!isLeft && <i className={`bi ${actionIcon}`} aria-hidden="true" />}
        </span>
      </span>
    </button>
  );
}

TrendingMediaCardLateral.propTypes = {
  media: PropTypes.object,
  rank: PropTypes.number.isRequired,
  side: PropTypes.oneOf(['left', 'right']).isRequired,
  animationClass: PropTypes.string,
  onSelect: PropTypes.func.isRequired
};
