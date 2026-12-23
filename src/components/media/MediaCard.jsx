import PropTypes from 'prop-types';
import {
  IMAGE_PLACEHOLDERS,
  isMediaUpcoming,
  resolveImageUrl
} from '../../models/utils/modelUtils.js';
import { Link } from 'react-router-dom';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { APP_ROUTES } from '../../utils/appRoutes.js';
import { buildTmdbSrcSet } from '../../utils/dom/imageUtils.js';
import '../../css/common/text.css';
import '../../css/media/mediaCard.css';

const TYPE_BADGE_STYLE = Object.freeze({
  movie: { iconClass: 'bi-film', badgeClass: 'bg-success' },
  tv: { iconClass: 'bi-tv', badgeClass: 'bg-primary' },
  season: { iconClass: 'bi-layers', badgeClass: 'media-card-type--season' },
  episode: { iconClass: 'bi-play-btn', badgeClass: 'media-card-type--episode' }
});

/**
 * Determine card kind (`'episode' | 'season' | 'movie' | 'tv'`) from item shape and media type.
 * @param {Object<string, any>} item
 * @param {'movie'|'tv'} type
 * @returns {'episode'|'season'|'movie'|'tv'}
 */
function resolveMediaKind(item, type) {
  if (item.seriesId && item.episodeNumber !== undefined && item.episodeNumber !== null) return 'episode';
  if (item.seriesId && item.seasonNumber !== undefined && item.seasonNumber !== null) return 'season';
  return type === 'movie' ? 'movie' : 'tv';
}

/**
 * Resolve localized title, route, subtitle metadata, badge, and artwork for a MediaCard item.
 * @param {Object<string, any>} item
 * @param {'movie'|'tv'} type
 * @param {{ t: (key: string) => string, formatTranslation: (text: string, params?: Object<string, *>) => string }} i18n
 */
function resolveMediaCardData(item, type, { t, formatTranslation }) {
  const kind = resolveMediaKind(item, type);
  const isEpisode = kind === 'episode';
  const mediaId = item.mediaId ?? item.id;
  const fallbackPoster = isEpisode ? IMAGE_PLACEHOLDERS.STILL : IMAGE_PLACEHOLDERS.POSTER;

  /** @type {string} */
  let title;
  let seriesTitle = '';
  let episodeTitle = '';
  /** @type {string} */
  let detailPath;
  /** @type {string} */
  let seasonsInfo;

  switch (kind) {
    case 'episode': {
      seriesTitle = item.seriesName || `${t('cards.tvType')} ${item.seriesId}`;
      episodeTitle = item.name || item.title || formatTranslation(t('detail.episodeLabel'), { number: item.episodeNumber });
      title = `${seriesTitle} - ${episodeTitle}`;
      detailPath = APP_ROUTES.episode(item.seriesId, item.seasonNumber, item.episodeNumber);
      seasonsInfo = `${formatTranslation(t('detail.seasonLabel'), { number: item.seasonNumber })} • ${formatTranslation(t('detail.episodeLabel'), { number: item.episodeNumber })}`;
      break;
    }
    case 'season': {
      const seasonLabel = formatTranslation(t('detail.seasonLabel'), { number: item.seasonNumber });
      const resolved = item.seriesName || item.title || item.name || '';
      title = resolved || (item.resolutionError ? `${seasonLabel} · ${t('cards.tvType')} ${item.seriesId}` : '');
      detailPath = APP_ROUTES.seriesOf(item.seriesId, item.seasonNumber);
      seasonsInfo = seasonLabel;
      break;
    }
    case 'movie': {
      const resolved = item.title || item.name || '';
      title = resolved || (item.resolutionError ? `${t('cards.movieType')} ${mediaId}` : '');
      detailPath = APP_ROUTES.movie(mediaId);
      const releaseDate = item.releaseDate || item.release_date || item.firstAirDate || item.first_air_date;
      seasonsInfo = String(releaseDate || '').slice(0, 4);
      break;
    }
    default: {
      const resolved = item.name || item.title || '';
      title = resolved || (item.resolutionError ? `${t('cards.tvType')} ${mediaId}` : '');
      detailPath = APP_ROUTES.seriesOf(mediaId);
      const year = String(item.firstAirDate || item.first_air_date || '').slice(0, 4);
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

  const badgeLabels = {
    movie: t('cards.movieType'),
    tv: t('cards.tvType'),
    season: t('detail.season'),
    episode: t('detail.episode')
  };
  const numericRating = Number(item.voteAverage ?? item.vote_average) || 0;
  const upcomingSeason = kind === 'tv' ? item.upcomingSeason : null;
  const rawPoster = item.posterUrl || item.stillUrl
    || (item.poster_path ? `https://image.tmdb.org/t/p/w500${item.poster_path}` : null)
    || (item.still_path ? `https://image.tmdb.org/t/p/w300${item.still_path}` : null);

  return {
    isEpisode,
    typeBadge: { ...TYPE_BADGE_STYLE[kind], label: badgeLabels[kind] },
    title,
    seriesTitle,
    episodeTitle,
    detailPath,
    fallbackPoster,
    posterSrc: resolveImageUrl(rawPoster, fallbackPoster),
    numericRating,
    rating: numericRating.toFixed(1),
    seasonsInfo,
    hasCameos: !isEpisode && Boolean(item.cameos?.length),
    upcomingSeason,
    upcomingSeasonLabel: upcomingSeason
      ? (upcomingSeason.name || formatTranslation(t('detail.seasonLabel'), { number: upcomingSeason.seasonNumber }))
      : ''
  };
}

/**
 * MediaCard
 * Card verticale con poster, titolo sottostante (fino a 2 righe), badge valutazione e indicazione cameo.
 * Supporta la variante 'filmography' per la filmografia di un attore con ruolo e badge upcoming.
 * @param {Object} props
 * @param {Object<string, *>} props.item Modello Movie/Series o credito TMDb con campi originali.
 * @param {'movie'|'tv'} [props.type='movie']
 * @param {boolean} [props.upcoming=false] Nasconde il rating per i media in uscita.
 * @param {boolean} [props.showType=false] Mostra un pill con il tipo di media.
 * @param {boolean} [props.showRating=true] Mostra il badge di valutazione.
 * @param {boolean} [props.showCameos=true] Mostra il badge cameo.
 * @param {'default'|'filmography'} [props.variant='default'] Variante di visualizzazione.
 * @param {string|null} [props.role] Ruolo/personaggio interpretato dall'attore (per variante filmography).
 * @returns {import('react').ReactElement|null}
 */
export default function MediaCard({
  item,
  type = 'movie',
  upcoming = false,
  showType = false,
  showRating = true,
  showCameos = true,
  variant = 'default',
  role = null
}) {
  const { t, formatTranslation } = useTranslation();

  if (!item) return null;

  const {
    isEpisode, typeBadge, title, seriesTitle, episodeTitle, detailPath, fallbackPoster, posterSrc,
    numericRating, rating, seasonsInfo, hasCameos, upcomingSeason, upcomingSeasonLabel
  } = resolveMediaCardData(item, type, { t, formatTranslation });
  const isFilmography = variant === 'filmography' || Boolean(role);
  const isUpcoming = Boolean(upcoming || item.upcoming || isMediaUpcoming(item));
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
                <i className="bi bi-star-fill text-warning"></i>
                {numericRating > 0 ? rating : t('cards.ratingNotAvailable')}
              </span>
            </div>
          )}

          {showType && (
            <span
              className={`media-card-type position-absolute top-0 start-0 media-card-badge-slot rounded-circle ${typeBadge.badgeClass} text-white shadow-sm`}
              role="img"
              aria-label={typeBadge.label}
              title={typeBadge.label}
            >
              <i className={`bi ${typeBadge.iconClass}`} aria-hidden="true" />
            </span>
          )}

          {showCameos && hasCameos && (
            <div className="position-absolute bottom-0 start-0 media-card-badge-slot">
              <span className="badge rounded-pill bg-success text-white shadow-sm d-flex align-items-center gap-1 media-card-badge">
                <i className="bi bi-eye-fill"></i> {t('cards.cameoBadge')}
              </span>
            </div>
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
              <i className="bi bi-clock-history me-1"></i>
              <span>{upcomingSeasonLabel}</span>
              <span className="ms-1 opacity-75">({t('cards.upcoming').toLowerCase()})</span>
            </div>
          )}

          {isFilmography && role && (
            <small className="media-card-role d-block" title={role}>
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
  type: PropTypes.oneOf(['movie', 'tv']),
  upcoming: PropTypes.bool,
  showType: PropTypes.bool,
  showRating: PropTypes.bool,
  showCameos: PropTypes.bool,
  variant: PropTypes.oneOf(['default', 'filmography']),
  role: PropTypes.string
};
