import PropTypes from 'prop-types';
import TVEpisodeCard from './TVEpisodeCard.jsx';
import TVSeasonSelection from './TVSeasonSelection.jsx';
import SeasonSelectionDropDown from './SeasonSelectionDropDown.jsx';
import MediaTrailerCard from '../media/MediaTrailerCard.jsx';
import MediaPreferencesBar from '../media/MediaPreferencesBar.jsx';
import { useTranslation } from '../../contexts/LanguageContext.jsx';
import { useDevice } from '../../contexts/DeviceContext.jsx';
import { getDetailBackdropSize } from '../../utils/dom/imageUtils.js';
import '../../css/tv/tvSeasonsSection.css';

// Ricava il numero episodi della stagione attiva o dai metadati della serie.
function resolveEpisodesCount(activeSeason, series, selectedSeasonNumber) {
  if (Array.isArray(activeSeason?.episodes)) return activeSeason.episodes.length;
  if (activeSeason?.episodeCount !== undefined && activeSeason?.episodeCount !== null) {
    return activeSeason.episodeCount;
  }
  return series.seasons?.find((s) => Number(s.seasonNumber) === Number(selectedSeasonNumber))?.episodeCount ?? 0;
}

/**
 * Guida stagioni ed elenco scrollabile degli episodi nella pagina serie TV.
 * @param {Object} props
 * @param {import('../../models/Series.js').Series|Object} [props.series]
 * @param {number} [props.selectedSeasonNumber=1]
 * @param {(seasonNumber: number) => void} props.onSelectSeason
 * @param {import('../../models/Season.js').Season|Object|null} [props.currentSeason]
 * @param {boolean} [props.isLoadingEpisodes=false]
 * @param {boolean} [props.failed=false]
 * @param {() => void} [props.onRetry]
 * @param {string} [props.className='']
 */
export default function TVSeasonsSection({
  series,
  selectedSeasonNumber = 1,
  onSelectSeason,
  currentSeason,
  isLoadingEpisodes = false,
  failed = false,
  onRetry,
  className = ''
}) {
  const { t, formatTranslation } = useTranslation();
  const { isMobile, isDesktop } = useDevice();

  if (!series) return null;

  const seasonPreferenceTarget = {
    mediaType: 'season',
    seriesId: series.id ?? null,
    seasonNumber: selectedSeasonNumber
  };

  const episodes = currentSeason?.episodes || [];
  const activeSeason = isLoadingEpisodes ? null : currentSeason;
  const displayedSeasonNumber = currentSeason?.seasonNumber ?? selectedSeasonNumber;
  const hasEpisodes = episodes.length > 0;
  const keepLayoutWhileLoading = !isMobile && isLoadingEpisodes && hasEpisodes;
  const showEpisodesList = hasEpisodes && (isLoadingEpisodes ? keepLayoutWhileLoading : !failed);
  const numSeasons = series.numberOfSeasons || 1;
  const episodesCount = resolveEpisodesCount(activeSeason, series, selectedSeasonNumber);
  const seasonLabelText = formatTranslation(t('detail.seasonLabel'), { number: selectedSeasonNumber });

  const seasonTrailerCard = (
    <MediaTrailerCard
      media={activeSeason}
      inline
      fallbackImage={series.getBackdropUrl?.(getDetailBackdropSize(isMobile))}
      ctaLabel={formatTranslation(t('detail.watchSeasonTrailer'), { number: selectedSeasonNumber })}
    />
  );

  const sectionHeading = (
    <h2 className="h4 text-white fw-bold mb-0 d-flex align-items-center gap-2 tv-seasons-title">
      <i className="bi bi-collection-play-fill text-success" aria-hidden="true" />
      {t('detail.seasonsGuideTitle')}
    </h2>
  );

  const seasonCountHeading = (
    <h3 className="h6 fw-bold text-white mb-0 tv-seasons-subtitle">
      {seasonLabelText} ({episodesCount} {episodesCount === 1 ? t('detail.episode') : t('detail.episodes')})
    </h3>
  );

  let statusContent = null;
  if (isLoadingEpisodes) {
    statusContent = (
      <div
        className={`tv-episodes-loading-placeholder d-flex flex-column align-items-center justify-content-center text-center${keepLayoutWhileLoading ? ' position-absolute top-0 start-0 w-100 h-100' : ''}`}
      >
        <div className="spinner-border text-success mb-2" role="status">
          <span className="visually-hidden">{t('common.loading')}</span>
        </div>
        <small className="text-white-50">{t('detail.loadingEpisodes')}</small>
      </div>
    );
  } else if (failed) {
    statusContent = (
      <div className="text-center py-3" role="alert">
        <p className="text-warning">{t('common.error')}</p>
        {onRetry && (
          <button type="button" className="btn btn-outline-success rounded-pill" onClick={onRetry}>
            {t('common.retry')}
          </button>
        )}
      </div>
    );
  } else if (!hasEpisodes) {
    statusContent = (
      <div className="d-flex align-items-center justify-content-center h-100 text-white-50 small">
        {t('common.noResults')}
      </div>
    );
  }

  return (
    <section className={`tv-seasons-section ${className}`.trim()}>
      {/* GUIDA ALLE STAGIONI: HEADER MOBILE */}
      {isMobile && (
        <div className="d-flex align-items-center justify-content-between mb-2 flex-wrap gap-2">
          {sectionHeading}
          <SeasonSelectionDropDown
            seasonsCount={numSeasons}
            selectedSeasonNumber={selectedSeasonNumber}
            onSelectSeason={onSelectSeason}
          />
        </div>
      )}

      {/* CONTENITORE EPISODI + PREFERENZE STAGIONE (DESKTOP/TABLET A GRIGLIA UNIFICATA, MOBILE CON RIQUADRO TRAILER E ICONE SENZA BOX) */}
      <div className={`tv-episodes-container w-100${isMobile ? ' d-flex flex-column' : ' tv-episodes-container--desktop'}`}>
        {isMobile ? (
          <div className="tv-episodes-header-group d-inline-flex align-self-center align-items-center justify-content-center mw-100 mb-1">
            <div className="tv-episodes-header-meta d-flex flex-column align-items-center text-center gap-0 min-w-0">
              <div className="tv-episodes-header-row d-flex align-items-center justify-content-center">
                {seasonCountHeading}
              </div>

              <div className="tv-season-preferences-mobile d-flex justify-content-center" role="group" aria-label={seasonLabelText}>
                <MediaPreferencesBar target={seasonPreferenceTarget} variant="icons-plain" />
              </div>
            </div>

            <div className="tv-season-trailer-mobile flex-shrink-0">
              {seasonTrailerCard}
            </div>
          </div>
        ) : (
          <>
            <div className="tv-seasons-header-main d-flex flex-column justify-content-between gap-3">
              {sectionHeading}
              <TVSeasonSelection
                seasonsCount={numSeasons}
                selectedSeasonNumber={selectedSeasonNumber}
                onSelectSeason={onSelectSeason}
                className="w-100 justify-content-center align-items-center"
              />
              {seasonCountHeading}
            </div>

            <div className="tv-season-trailer-box d-flex align-items-stretch justify-content-center">
              {seasonTrailerCard}
            </div>
          </>
        )}

        <div className="tv-episodes-content-area position-relative d-flex flex-column">
          {showEpisodesList && (
            <div
              key={displayedSeasonNumber}
              className={`tv-episodes-scroll-container d-flex flex-column gap-3 py-2${keepLayoutWhileLoading ? ' invisible pe-none' : ''}`}
              inert={keepLayoutWhileLoading}
              aria-hidden={keepLayoutWhileLoading}
            >
              {episodes.map((ep) => (
                <TVEpisodeCard
                  key={ep.episodeNumber}
                  episode={ep}
                  className="w-100"
                />
              ))}
            </div>
          )}

          {statusContent}
        </div>

        {!isMobile && (
          <aside className="tv-season-preferences-box pt-4 pt-lg-5" role="group" aria-label={seasonLabelText}>
            <MediaPreferencesBar
              target={seasonPreferenceTarget}
              variant={isDesktop ? 'triangle' : 'stacked'}
              className={isDesktop ? '' : 'w-100'}
            />
          </aside>
        )}
      </div>
    </section>
  );
}

TVSeasonsSection.propTypes = {
  series: PropTypes.object,
  selectedSeasonNumber: PropTypes.number,
  onSelectSeason: PropTypes.func.isRequired,
  currentSeason: PropTypes.object,
  isLoadingEpisodes: PropTypes.bool,
  failed: PropTypes.bool,
  onRetry: PropTypes.func,
  className: PropTypes.string
};
