import PropTypes from 'prop-types';
import { useState } from 'react';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { formatDate } from '../../utils/formatters.js';
import { buildTmdbSrcSet } from '../../utils/imageUtils.js';
import { IMAGE_PLACEHOLDERS } from '../../models/utils/modelUtils.js';
import GlareHover from '../reactbits/GlareHover.jsx';
import '../../css/media/mediaDetail.css';
import '../../css/common/mediaIconButton.css';

/**
 * Build the technical metadata rows for a Movie, Series, or Episode model.
 * @param {Object<string, any>} media
 * @param {'movie'|'tv'|'episode'} type
 * @param {string} title
 * @param {string} langKey
 * @param {string} locale
 * @param {string} unavailable
 * @returns {Array<{ key: string, value: string|number, className?: string }>}
 */
function buildDetailRows(media, type, title, langKey, locale, unavailable) {
  if (type === 'episode') {
    return [
      { key: 'season', value: media.seasonNumber ?? unavailable },
      { key: 'episode', value: media.episodeNumber ?? unavailable },
      { key: 'airedOn', value: media.airDate ? formatDate(media.airDate, locale) : unavailable },
      { key: 'runtime', value: media.getRuntime(langKey) || unavailable }
    ];
  }

  const isMovie = type === 'movie';
  const firstYear = media.firstAirDate?.slice(0, 4);
  const lastYear = media.lastAirDate?.slice(0, 4);
  const airingPeriod = firstYear && lastYear && firstYear !== lastYear
    ? `${firstYear} - ${lastYear}`
    : firstYear || lastYear || unavailable;

  const productionValue = [...new Set(
    [...(media.networks || []), ...(media.productionCompanies || [])]
      .map((item) => item?.name)
      .filter(Boolean)
  )].join(', ') || unavailable;

  return [
    {
      key: 'originalTitle',
      value: (isMovie ? media.originalTitle : media.originalName) || title,
      className: 'text-truncate media-detail-original-title'
    },
    ...(isMovie
      ? [
          { key: 'releaseDate', value: media.releaseDate ? formatDate(media.releaseDate, locale) : unavailable },
          { key: 'runtime', value: media.getRuntime(langKey) || unavailable }
        ]
      : [
          { key: 'seasons', value: media.numberOfSeasons || unavailable },
          { key: 'episodes', value: media.numberOfEpisodes || unavailable },
          { key: 'airingPeriod', value: airingPeriod }
        ]),
    {
      key: 'originalLanguage',
      value: media.originalLanguage || unavailable,
      className: 'badge px-2 py-1 text-uppercase media-detail-language-badge'
    },
    ...(isMovie
      ? [
          { key: 'budget', value: media.getBudget(langKey) },
          { key: 'revenue', value: media.getRevenue(langKey), className: 'media-detail-revenue' }
        ]
      : []),
    {
      key: 'status',
      value: media.getStatusLabel(langKey),
      className: 'badge rounded-pill px-3 py-1 shadow-sm media-detail-status-badge'
    },
    {
      key: 'production',
      value: productionValue,
      className: 'text-white media-detail-stat-value'
    }
  ];
}

/**
 * Technical details for a Movie, Series, or Episode model.
 * @param {Object} props
 * @param {Object|null} props.media
 * @param {'movie'|'tv'|'episode'} [props.type='movie']
 * @returns {import('react').ReactElement|null}
 */
export default function MediaDetail({ media, type = 'movie' }) {
  const { t, langKey, language } = useTranslation();
  const { isMobile } = useDevice();
  const [isCollapsed, setIsCollapsed] = useState(true);

  if (!media) return null;

  const isEpisode = type === 'episode';
  const title = type === 'movie' ? media.getTitle(langKey) : media.getName(langKey);
  const posterSrc = media.getPosterUrl(langKey);
  const posterSrcSet = buildTmdbSrcSet(posterSrc, isEpisode);
  const fallbackPoster = isEpisode ? IMAGE_PLACEHOLDERS.STILL : IMAGE_PLACEHOLDERS.POSTER;
  const rows = buildDetailRows(media, type, title, langKey, language || langKey, t('common.notAvailable'));

  return (
    <div className={`glass-card rounded-4 p-3 p-md-4 shadow-sm text-white h-100 position-relative media-detail-card ${isMobile && isCollapsed ? 'media-detail-collapsed' : ''}`}>
      {isMobile && (
        <button
          type="button"
          onClick={() => setIsCollapsed((prev) => !prev)}
          className="media-icon-button media-card-collapse-btn"
          aria-label={isCollapsed ? t('detail.expand') : t('detail.collapse')}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? t('detail.expand') : t('detail.collapse')}
        >
          <i className={`bi bi-chevron-up text-white media-card-collapse-icon ${isCollapsed ? 'is-collapsed' : ''}`} aria-hidden="true" />
        </button>
      )}

      <div className="d-flex gap-2 gap-md-3 align-items-center pe-5 pe-md-0 mb-2 mb-md-3">
        <div className="rounded-3 overflow-hidden bg-dark shadow-sm flex-shrink-0 media-detail-stat-poster">
          <GlareHover
            width="100%"
            height="100%"
            borderRadius="inherit"
            borderColor="transparent"
            glareColor="#10b981"
            glareOpacity={0.18}
            glareSize={36}
            transitionDuration={650}
            className="w-100 h-100 d-block"
          >
            <img
              src={posterSrc}
              srcSet={posterSrcSet}
              sizes={posterSrcSet ? '(max-width: 767.98px) 96px, 160px' : undefined}
              alt={title}
              className="w-100 h-100 object-fit-cover"
              decoding="async"
              onError={(e) => {
                e.currentTarget.srcset = '';
                e.currentTarget.src = fallbackPoster;
              }}
            />
          </GlareHover>
        </div>
        <div className="flex-grow-1 min-w-0">
          <h3 className="h6 fw-bold text-white mb-1 d-flex align-items-center gap-2 media-detail-stats-title">
            {t('detail.statsAndDetails')}
          </h3>
          <small className="fw-medium media-detail-stats-subtitle">{t('detail.technicalSheet')}</small>
        </div>
      </div>

      <div className={`media-collapse-wrapper ${isMobile && isCollapsed ? 'collapsed' : ''}`}>
        <div className="media-collapse-inner">
          <ul className="list-unstyled mb-0 d-flex flex-column gap-2 gap-md-3 small pt-1">
            {rows.map(({ key, value, className = 'text-white media-detail-stat-value' }, index) => (
              <li
                key={key}
                className={`d-flex justify-content-between ${key === 'production' ? 'align-items-start' : 'align-items-center'} gap-2 ${index === rows.length - 1 ? '' : 'border-bottom border-white border-opacity-10 pb-1 pb-md-2'}`}
              >
                <span className="media-detail-stat-label flex-shrink-0">{t(`detail.${key}`)}</span>
                <span
                  className={`fw-bold text-end ${className}`}
                  title={typeof value === 'string' ? value : undefined}
                >
                  {value}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

MediaDetail.propTypes = {
  media: PropTypes.object,
  type: PropTypes.oneOf(['movie', 'tv', 'episode'])
};
