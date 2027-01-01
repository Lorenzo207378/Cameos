import { useState, useEffect, useRef } from 'react';
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import MediaPreferencesBar from '../media/MediaPreferencesBar.jsx';
import { formatDate } from '../../utils/formatters/itemFormatters.js';
import { buildTmdbSrcSet, IMAGE_PLACEHOLDERS } from '../../utils/dom/imageUtils.js';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import '../../css/common/mediaIconButton.css';
import '../../css/tv/tvSeasonsSection.css';

/**
 * Scheda episodio espandibile con still, data messa in onda, voto e link al dettaglio.
 * @param {Object} props
 * @param {import('../../models/Episode.js').Episode|Object} props.episode
 * @param {string} [props.className='']
 */
export default function TVEpisodeCard({ episode, className = '' }) {
  const { t, normalizedLang, formatTranslation } = useTranslation();
  const { isMobile } = useDevice();

  const [isExpanded, setIsExpanded] = useState(false);
  const cardRef = useRef(/** @type {HTMLDivElement|null} */ (null));

  useEffect(() => {
    if (isExpanded && cardRef.current && !cardRef.current.nextElementSibling) {
      cardRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isExpanded]);

  const epNum = episode.episodeNumber ?? 1;
  const epTitle = episode.name || formatTranslation(t('detail.episodeLabel'), { number: epNum });
  const epOverview = episode.overview || t('detail.overviewUnavailable');
  const stillSrc = episode.getStillUrl();
  const stillSrcSet = buildTmdbSrcSet(stillSrc, true);
  const formattedAirDate = episode.airDate ? formatDate(episode.airDate, normalizedLang) : null;
  const rating = episode.voteAverage > 0 ? Number(episode.voteAverage).toFixed(1) : null;
  const expandLabel = isExpanded ? t('detail.collapse') : t('detail.expand');

  const toggleExpand = () => {
    setIsExpanded((prev) => !prev);
  };

  const stillImage = (
    <img
      src={stillSrc}
      srcSet={stillSrcSet}
      sizes={stillSrcSet ? '(max-width: 767.98px) 148px, 168px' : undefined}
      alt={epTitle}
      className="w-100 h-100 object-fit-cover"
      loading="lazy"
      decoding="async"
      onError={(e) => {
        e.currentTarget.srcset = '';
        e.currentTarget.src = IMAGE_PLACEHOLDERS.STILL;
      }}
    />
  );

  const ratingPill = rating ? (
    <span className="badge rounded-pill bg-warning text-dark tv-episode-rating-pill shadow-sm">
      <i className="bi bi-star-fill" aria-hidden="true" /> {rating}
    </span>
  ) : null;

  const episodeLink = episode.seriesId && episode.seasonNumber !== null && episode.seasonNumber !== undefined
    ? APP_ROUTES.episode(episode.seriesId, episode.seasonNumber, epNum)
    : '#';

  const detailsLink = isExpanded ? (
    <Link
      to={episodeLink}
      onClick={(e) => e.stopPropagation()}
      className="tv-episode-details-btn fw-semibold text-decoration-none d-inline-flex align-items-center gap-1 ms-auto"
    >
      {t('detail.episodeDetails')} <i className="bi bi-chevron-right" aria-hidden="true" />
    </Link>
  ) : null;

  return (
    <div
      ref={cardRef}
      className={`tv-episode-card bg-dark bg-opacity-50 border border-secondary border-opacity-25 rounded-3 p-2 p-md-3${isExpanded ? ' is-expanded' : ''}${className ? ` ${className}` : ''}`}
      onClick={toggleExpand}
    >
      {/* Riga superiore (pill numero, titolo, durata e pulsante collasso) */}
      <div className="d-flex align-items-center justify-content-between mb-1 gap-2">
        <div className="d-flex align-items-center gap-2 min-w-0 flex-wrap">
          <span className="badge bg-secondary bg-opacity-50 text-white-50 fw-semibold flex-shrink-0 tv-episode-pill">
            Ep. {epNum}
          </span>
          <h4 className="fw-bold text-white mb-0 text-truncate tv-episode-title" title={epTitle}>
            {epTitle}
          </h4>
        </div>

        <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-auto tv-episode-header-actions">
          {episode.runtime ? (
            <span className="text-white-50 small fw-medium tv-episode-meta-text">
              {episode.runtime}{t('detail.minShort')}
            </span>
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleExpand();
            }}
            className="media-icon-button tv-episode-collapse-btn"
            aria-label={expandLabel}
            aria-expanded={isExpanded}
            title={expandLabel}
          >
            <i
              className={`bi bi-chevron-up text-white media-card-collapse-icon tv-episode-collapse-icon ${
                !isExpanded ? 'is-collapsed' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* VISTA COLLASSATA */}
      <div className={`media-collapse-wrapper ${isExpanded ? 'collapsed' : ''}`}>
        <div className="media-collapse-inner">
          <div className="text-white-50 small tv-episode-overview-collapsed pt-1">
            {epOverview}
          </div>
        </div>
      </div>

      {/* VISTA ESPANSA */}
      <div className={`media-collapse-wrapper ${!isExpanded ? 'collapsed' : ''}`}>
        <div className="media-collapse-inner">
          {isMobile ? (
            <div className="tv-episode-expanded-mobile pt-2 d-flex flex-column gap-2">
              <div className="tv-episode-mobile-media-row d-flex align-items-center gap-2">
                <div className="tv-episode-still-container tv-episode-still-mobile rounded-2 overflow-hidden bg-dark shadow-sm">
                  {stillImage}
                </div>

                <div className="tv-episode-mobile-meta d-flex align-items-center flex-grow-1 min-w-0">
                  <div className="tv-episode-mobile-meta-group d-flex flex-column align-items-start gap-1 mw-100">
                    {formattedAirDate && (
                      <div className="tv-episode-air-date-block d-flex align-items-baseline flex-wrap column-gap-1">
                        <span className="tv-episode-air-date-label">{t('detail.airedLabel')}</span>
                        <span className="tv-episode-air-date-val">{formattedAirDate}</span>
                      </div>
                    )}
                    {isExpanded && (
                      <div
                        className="tv-episode-preferences tv-episode-preferences--mobile"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <MediaPreferencesBar target={episode} variant="icons-plain" />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="text-white-50 small tv-episode-overview-expanded">{epOverview}</div>

              <div className="tv-episode-mobile-btn-row d-flex align-items-center justify-content-between gap-2 mt-1">
                {ratingPill}
                {detailsLink}
              </div>
            </div>
          ) : (
            <>
              <div className="tv-episode-expanded-body d-flex align-items-center gap-3 pt-2">
                <div className="tv-episode-still-container rounded-2 overflow-hidden bg-dark shadow-sm">
                  {stillImage}
                </div>

                <div className="tv-episode-expanded-content d-flex flex-column flex-grow-1 min-w-0">
                  <div className="text-white-50 small tv-episode-overview-expanded">{epOverview}</div>
                  {(formattedAirDate || ratingPill) && (
                    <div className="tv-episode-meta-row d-flex align-items-center flex-wrap gap-2 mt-2 pt-0">
                      {formattedAirDate && (
                        <span className="text-white-50 small tv-episode-meta-text">
                          {formatTranslation(t('detail.airedOnPrefix'), { date: formattedAirDate })}
                        </span>
                      )}
                      {ratingPill}
                    </div>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="tv-episode-preferences mt-2" onClick={(event) => event.stopPropagation()}>
                  <MediaPreferencesBar target={episode}>
                    {detailsLink}
                  </MediaPreferencesBar>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

TVEpisodeCard.propTypes = {
  episode: PropTypes.object.isRequired,
  className: PropTypes.string
};
