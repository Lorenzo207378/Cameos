import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';
import { isMediaUpcoming } from '../../utils/media/mediaReference.js';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { buildTmdbSrcSet, IMAGE_PLACEHOLDERS, resolveImageUrl } from '../../utils/dom/imageUtils.js';
import '../../css/common/text.css';
import '../../css/media/mediaCard.css';

const TYPE_BADGE_STYLE = Object.freeze({
  movie: { iconClass: 'bi-film', badgeClass: 'bg-success' },
  tv: { iconClass: 'bi-tv', badgeClass: 'bg-primary' },
  season: { iconClass: 'bi-layers', badgeClass: 'media-card-type--season' },
  episode: { iconClass: 'bi-play-btn', badgeClass: 'media-card-type--episode' }
});

/**
 * Resolve localized title, route, subtitle metadata, and artwork for a normalized media card item.
 * @param {Object<string, any>} item
 * @param {{ t: (key: string) => string, formatTranslation: (text: string, params?: Object<string, *>) => string, showType: boolean }} options
 */
function resolveMediaCardData(item, { t, formatTranslation, showType }) {
  /** @type {keyof typeof TYPE_BADGE_STYLE} */
  const kind = item.mediaType;
  const isEpisode = kind === 'episode';
  const mediaId = item.mediaId ?? item.id;
  const fallbackPoster = isEpisode ? IMAGE_PLACEHOLDERS.STILL : IMAGE_PLACEHOLDERS.POSTER;

  /** @type {string} */
  let title;
  let typeLabel = '';
  let seriesTitle = '';
  let episodeTitle = '';
  /** @type {string} */
  let detailPath;
  /** @type {string} */
  let seasonsInfo;

  switch (kind) {
    case 'episode': {
      if (showType) typeLabel = t('detail.episode');
      seriesTitle = item.seriesName || `${t('cards.tvType')} ${item.seriesId}`;
      episodeTitle = item.name || formatTranslation(t('detail.episodeLabel'), { number: item.episodeNumber });
      title = `${seriesTitle} - ${episodeTitle}`;
      detailPath = APP_ROUTES.episode(item.seriesId, item.seasonNumber, item.episodeNumber);
      seasonsInfo = `${formatTranslation(t('detail.seasonLabel'), { number: item.seasonNumber })} • ${formatTranslation(t('detail.episodeLabel'), { number: item.episodeNumber })}`;
      break;
    }
    case 'season': {
      if (showType) typeLabel = t('detail.season');
      const seasonLabel = formatTranslation(t('detail.seasonLabel'), { number: item.seasonNumber });
      const resolved = item.seriesName || item.name || '';
      title = resolved || (item.resolutionError ? `${seasonLabel} · ${t('cards.tvType')} ${item.seriesId}` : '');
      detailPath = APP_ROUTES.seriesOf(item.seriesId, item.seasonNumber);
      seasonsInfo = seasonLabel;
      break;
    }
    case 'movie': {
      if (showType) typeLabel = t('cards.movieType');
      const resolved = item.title || '';
      title = resolved || (item.resolutionError ? `${t('cards.movieType')} ${mediaId}` : '');
      detailPath = APP_ROUTES.movie(mediaId);
      seasonsInfo = String(item.releaseDate || '').slice(0, 4);
      break;
    }
    case 'tv': {
      if (showType) typeLabel = t('cards.tvType');
      const resolved = item.name || '';
      title = resolved || (item.resolutionError ? `${t('cards.tvType')} ${mediaId}` : '');
      detailPath = APP_ROUTES.seriesOf(mediaId);
      const year = String(item.firstAirDate || '').slice(0, 4);
      const episodeCount = Number(item.episodeCount) || 0;
      if (item.numberOfSeasons) {
        seasonsInfo = formatTranslation(t('slider.seasonsShort'), { count: item.numberOfSeasons });
      } else if (episodeCount > 0) {
        const episodesLabel = formatTranslation(t('slider.episodesShort'), { count: episodeCount });
        seasonsInfo = year ? `${year} • ${episodesLabel}` : episodesLabel;
      } else {
        seasonsInfo = year;
      }
      break;
    }
  }

  const upcomingSeason = kind === 'tv' ? item.upcomingSeason : null;

  return {
    kind,
    typeLabel,
    isEpisode,
    title,
    seriesTitle,
    episodeTitle,
    detailPath,
    fallbackPoster,
    posterSrc: resolveImageUrl(item.posterUrl || item.stillUrl, fallbackPoster),
    seasonsInfo,
    upcomingSeason,
    upcomingSeasonLabel: upcomingSeason
      ? (upcomingSeason.name || formatTranslation(t('detail.seasonLabel'), { number: upcomingSeason.seasonNumber }))
      : ''
  };
}

/**
 * MediaCard
 * Card verticale con poster, titolo sottostante e badge valutazione/tipo.
 * La modalità filmografia viene attivata automaticamente quando `role` è valorizzato.
 * @param {Object} props
 * @param {Object<string, *>} props.item Istanza Movie/Series/Season/Episode o credito filmografico normalizzato.
 * @param {boolean} [props.upcoming=false] Nasconde il rating per i media in uscita.
 * @param {boolean} [props.showType=false] Mostra il pill con il tipo di media.
 * @param {boolean} [props.showRating=true] Mostra il badge di valutazione.
 * @param {string|null} [props.role=null] Ruolo/personaggio interpretato dall'attore (attiva la modalità filmografia).
 * @returns {import('react').ReactElement|null}
 */
export default function MediaCard({
  item,
  upcoming = false,
  showType = false,
  showRating = true,
  role = null
}) {
  const { t, formatTranslation } = useTranslation();

  if (!item) return null;

  const {
    kind, typeLabel, isEpisode, title, seriesTitle, episodeTitle, detailPath,
    fallbackPoster, posterSrc, seasonsInfo, upcomingSeason, upcomingSeasonLabel
  } = resolveMediaCardData(item, { t, formatTranslation, showType });
  const isFilmography = Boolean(role);
  const isUpcoming = Boolean(upcoming || item.upcoming || isMediaUpcoming(item));
  const numericRating = Number(item.voteAverage) || 0;
  const posterSrcSet = buildTmdbSrcSet(posterSrc, isEpisode);

  return (
    <div className={`media-card flex-shrink-0 ${isEpisode ? 'media-card--episode ' : ''}${isFilmography ? 'media-card-filmography' : ''}`.trim()}>
      <Link to={detailPath} className="media-card-link">
        <div className="media-card-poster">
          <img
            src={posterSrc}
            srcSet={posterSrcSet}
            sizes={posterSrcSet ? '(max-width: 575.98px) 110px, (max-width: 991.98px) 176px, 220px' : undefined}
            alt={title}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.srcset = '';
              e.currentTarget.src = fallbackPoster;
            }}
          />

          {showRating && !isUpcoming && (
            <div className="position-absolute top-0 end-0 media-card-badge-slot">
              <span className="badge bg-dark bg-opacity-75 text-warning fw-bold d-flex align-items-center gap-1 shadow-sm media-card-badge">
                <i className="bi bi-star-fill text-warning" aria-hidden="true" />
                {numericRating > 0 ? numericRating.toFixed(1) : t('cards.ratingNotAvailable')}
              </span>
            </div>
          )}

          {showType && (
            <span
              className={`media-card-type position-absolute top-0 start-0 media-card-badge-slot rounded-circle ${TYPE_BADGE_STYLE[kind].badgeClass} text-white shadow-sm`}
              role="img"
              aria-label={typeLabel}
              title={typeLabel}
            >
              <i className={`bi ${TYPE_BADGE_STYLE[kind].iconClass}`} aria-hidden="true" />
            </span>
          )}
        </div>

        <div className="media-card-body">
          {isEpisode ? (
            <>
              <h3
                className="fw-bold text-white media-card-episode-series text-single-line mb-0"
                title={seriesTitle}
              >
                {seriesTitle}
              </h3>
              <p
                className="media-card-episode-title text-single-line"
                title={episodeTitle}
              >
                {episodeTitle}
              </p>
            </>
          ) : (
            <h3
              className="fw-bold text-white media-card-title text-lines"
              title={title}
            >
              {title}
            </h3>
          )}
          <div className="media-card-meta text-white-50" title={seasonsInfo || undefined}>
            <span>{seasonsInfo}</span>
          </div>

          {upcomingSeason && upcomingSeason.seasonNumber > 1 && (
            <div
              className="media-card-upcoming-season fw-semibold text-truncate mt-1"
              title={`${upcomingSeasonLabel} - ${t('cards.upcoming')}`}
            >
              <i className="bi bi-clock-history me-1" aria-hidden="true" />
              <span>{upcomingSeasonLabel}</span>
              <span className="ms-1 opacity-75">({t('cards.upcoming').toLowerCase()})</span>
            </div>
          )}

          {isFilmography && (
            <small className="media-card-role d-block" title={role || undefined}>
              {role}
            </small>
          )}

          {isFilmography && isUpcoming && (
            <div className="d-flex justify-content-center mt-1">
              <span className="media-card-upcoming-box text-truncate" title={t('cards.upcoming')}>
                {t('cards.upcoming')}
              </span>
            </div>
          )}

          {item.resolutionError && (
            <small className="d-block text-warning text-truncate mt-1" role="status" title={t('cards.detailsUnavailable')}>
              <i className="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
              {t('cards.detailsUnavailable')}
            </small>
          )}
        </div>
      </Link>
    </div>
  );
}

MediaCard.propTypes = {
  item: PropTypes.object,
  upcoming: PropTypes.bool,
  showType: PropTypes.bool,
  showRating: PropTypes.bool,
  role: PropTypes.string
};
