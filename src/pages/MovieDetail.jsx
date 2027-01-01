import { useGoBack, useScrollToTop } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import { useCallback, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import CastCarousel from '../components/media/CastCarousel.jsx';
import CameoCarousel from '../components/cameo/CameoCarousel.jsx';
import MediaCarousel from '../components/media/MediaCarousel.jsx';
import MediaOverview from '../components/media/MediaOverview.jsx';
import MediaDetail from '../components/media/MediaDetail.jsx';
import MediaProvidersSection from '../components/media/MediaProvidersSection.jsx';
import MediaTrailerCard from '../components/media/MediaTrailerCard.jsx';
import MediaPreferencesBar from '../components/media/MediaPreferencesBar.jsx';
import DetailBackdrop from '../components/media/DetailBackdrop.jsx';
import PageNotFound from './PageNotFound.jsx';
import CrewCredits from '../components/media/CrewCredits.jsx';
import ReviewSection from '../components/media/ReviewSection.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useDevice } from '../contexts/DeviceContext.jsx';
import { getDetailBackdropSize } from '../utils/dom/imageUtils.js';
import { useMovieViewModel } from '../viewmodel/useViewModel.js';
import '../css/common/text.css';
import '../css/common/carouselControls.css';
import '../css/common/mediaDetailPage.css';

export default function MovieDetail() {
  const { id } = useParams();
  const { t, normalizedLang } = useTranslation();
  const { isMobile } = useDevice();
  const movieViewModel = useMovieViewModel({ language: normalizedLang });

  const {
    selectedMovie, requestedMovieId, movieError, isMovieLoading,
    loadMovieDetails, getRelatedMovies, getMovieCastAndCameos
  } = movieViewModel;
  const loading = isMovieLoading(id);
  const activeMovieError = String(requestedMovieId) === String(id) ? movieError : null;

  const refreshMovie = useCallback((force = false) => {
    return loadMovieDetails({ movieId: id, language: normalizedLang, force });
  }, [id, normalizedLang, loadMovieDetails]);

  useEffect(() => {
    if (id) void refreshMovie();
  }, [id, refreshMovie]);

  const movie = selectedMovie && String(selectedMovie.id) === String(id) ? selectedMovie : null;

  const { cast, cameos } = useMemo(
    () => getMovieCastAndCameos(movie),
    [movie, getMovieCastAndCameos]
  );

  const relatedMovies = useMemo(
    () => getRelatedMovies(movie),
    [movie, getRelatedMovies]
  );

  useScrollToTop(id, Boolean(movie));

  const goBack = useGoBack(APP_ROUTES.movies);

  if (!loading && !movie) {
    return <PageNotFound onRetry={activeMovieError ? () => refreshMovie(true) : undefined} />;
  }

  if (!movie) {
    return <LoadingScreen />;
  }

  const backdropSrc = movie.getBackdropUrl(getDetailBackdropSize(isMobile));
  const movieTitle = movie.title;
  const movieTagline = movie.tagline;

  const directors = movie.getDirectors();
  const writers = movie.getWriters();

  return (
    <div className="film-detail-page position-relative w-100 min-vh-100 pb-5">
      <DetailBackdrop src={backdropSrc} />

      {/* CONTENUTO DELLA PAGINA SOPRA LO SFONDO */}
      <div className="position-relative z-1 w-100 carousel-page-padding carousel-page-padding-compact pt-2 pt-md-3">
        <div className="film-detail-top-content">
          {/* PULSANTE CIRCOLARE PER TORNARE INDIETRO (IN ALTO A SINISTRA) + TRAILER (IN ALTO A DESTRA) */}
          <div className="film-detail-top-bar d-flex align-items-start justify-content-between mb-2 mb-md-3 position-relative">
            <button
              type="button"
              onClick={goBack}
              className="btn btn-dark rounded-circle d-flex align-items-center justify-content-center border border-secondary border-opacity-50 shadow-lg back-btn flex-shrink-0"
              aria-label={t('detail.goBack')}
              title={t('detail.goBack')}
            >
              <i className="bi bi-arrow-left text-white" aria-hidden="true" />
            </button>
            <MediaTrailerCard media={movie} className="align-items-end" />
          </div>

          {/* HERO INFO DEL FILM (TITOLO & TAGLINE IN BIANCO) */}
          <div className="mb-2 mb-md-5 film-detail-heading">
            <h1 className="fw-bold text-white mb-2 film-detail-title">
              {movieTitle}
            </h1>
            {movieTagline && (
              <p className="text-white fw-semibold mb-4 film-detail-tagline">
                {movieTagline}
              </p>
            )}
          </div>

          <section className="row g-3 g-md-4 mb-3 mb-md-4 align-items-start film-detail-info-section">
            <div className="col-12 col-lg-8">

              <MediaOverview media={movie} className="mb-1 mb-md-3" />

              {!isMobile && (
                <MediaProvidersSection media={movie} className="mb-3" />
              )}

              {/* BARRA PULSANTI PREFERENZE */}
              <MediaPreferencesBar target={movie} className="mt-2 mt-md-3 mb-1 mb-md-2">
                {isMobile && <MediaProvidersSection media={movie} isModal />}
              </MediaPreferencesBar>
            </div>
            <div className="col-12 col-lg-4">
              <MediaDetail media={movie} className="h-100" />
            </div>
          </section>
        </div>

        {/* PORZIONE INFERIORE: CAROUSEL ATTORI & REGIA */}
        <CastCarousel cast={cast} title={t('cast.title')} className="mb-3 mb-md-4" />

        {/* REGIA & SCENEGGIATURA: DUE LISTE ORIZZONTALI DI NOMI */}
        <CrewCredits directors={directors} writers={writers} className="mb-4 mb-md-5" />

        {/* CAROUSEL CAMEO */}
        <CameoCarousel cameos={cameos} className="mb-3 mb-md-4" />

        {/* CAROUSEL CORRELATI: POTREBBE INTERESSARTI ANCHE */}
        <MediaCarousel
          key={`related-movie-${movie.id}`}
          title={t('detail.relatedMedia')}
          items={relatedMovies}
          type="movie"
          className="mb-3 mb-md-4"
        />

        {/* SEZIONE: RECENSIONI UTENTI SCROLLABILI & FORM */}
        <ReviewSection
          key={movie.id}
          media={movie}
          onRefresh={refreshMovie}
          collapsible
          title={isMobile ? t('reviews.sectionTitle') : `${t('reviews.sectionTitle')} - ${movieTitle}`}
          className="mt-4 mt-md-5"
        />
      </div>
    </div>
  );
}
