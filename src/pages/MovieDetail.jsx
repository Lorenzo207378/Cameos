import { useGoBack, useScrollToTop } from '../utils/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import CastCarousel from '../components/media/CastCarousel.jsx';
import CameoCarousel from '../components/cameo/CameoCarousel.jsx';
import MediaOverview from '../components/media/MediaOverview.jsx';
import MediaDetail from '../components/media/MediaDetail.jsx';
import MediaProvidersSection from '../components/media/MediaProvidersSection.jsx';
import MediaTrailerCard from '../components/media/MediaTrailerCard.jsx';
import MediaPreferencesBar from '../components/media/MediaPreferencesBar.jsx';
import { DetailBackdrop, DetailNotFound } from '../components/media/MediaDetailLayout.jsx';
import CrewCredits from '../components/media/CrewCredits.jsx';
import ReviewSection from '../components/ReviewSection.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import { getReviewsForTarget } from '../data/catalogData.js';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useDevice } from '../contexts/DeviceContext.jsx';
import { getDetailBackdropSize, useMovieImagesReady } from '../utils/imageUtils.js';
import { useMovieViewModel, useCameoViewModel } from '../viewmodel/index.js';
import '../css/common/text.css';
import '../css/common/carouselControls.css';
import '../css/common/mediaDetailPage.css';

export default function MovieDetail() {
  const { id } = useParams();
  const { t, langKey, normalizedLang } = useTranslation();
  const { isMobile } = useDevice();
  const movieViewModel = useMovieViewModel({ language: normalizedLang });
  const cameoViewModel = useCameoViewModel({ language: normalizedLang });

  const { selectedMovie, requestedMovieId, movieError, isMovieLoading, loadMovieDetails } = movieViewModel;
  const { getMovieCastAndCameos } = cameoViewModel;
  const loading = isMovieLoading(id);
  const activeMovieError = String(requestedMovieId) === String(id) ? movieError : null;

  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isProvidersModalOpen, setIsProvidersModalOpen] = useState(false);
  const [revealedMovieId, setRevealedMovieId] = useState(/** @type {string|null} */ (null));

  const fetchMovieData = useEffectEvent((targetId) => {
    void loadMovieDetails({ movieId: targetId, appendCredits: true, language: normalizedLang });
  });

  useEffect(() => {
    if (id) {
      fetchMovieData(id);
    }
  }, [id]);

  const handleRetryMovie = useCallback(() => {
    if (!id) return;
    void loadMovieDetails({ movieId: id, appendCredits: true, language: normalizedLang, force: true });
  }, [id, normalizedLang, loadMovieDetails]);

  const movie = selectedMovie && String(selectedMovie.id) === String(id) ? selectedMovie : null;

  const { cast, cameos } = useMemo(
    () => getMovieCastAndCameos(movie, { language: normalizedLang }),
    [movie, normalizedLang, getMovieCastAndCameos]
  );

  const reviews = useMemo(() => {
    return movie ? getReviewsForTarget(`movie:${movie.id}`) : [];
  }, [movie]);

  const movieId = movie ? String(movie.id) : null;
  const backdropSrc = movie?.getBackdropUrl(langKey, getDetailBackdropSize(isMobile));
  const isImageReady = useMovieImagesReady(movieId, backdropSrc);
  const isReadyNow = Boolean(movie && movieId === String(id) && isImageReady && !loading);
  if (isReadyNow && revealedMovieId !== movieId) {
    setRevealedMovieId(movieId);
  }
  const isPageReady = isReadyNow || Boolean(movie && movieId === String(id) && revealedMovieId === movieId);

  useScrollToTop(id, isPageReady);

  const goBack = useGoBack(APP_ROUTES.movies);

  if (!loading && !movie) {
    return (
      <DetailNotFound
        icon="bi-film"
        title={activeMovieError ? t('common.error') : t('detail.movieNotFound')}
        onBack={goBack}
        onRetry={activeMovieError ? handleRetryMovie : undefined}
      />
    );
  }

  if (!isPageReady || !movie) {
    return <LoadingScreen />;
  }

  const movieTitle = movie.getTitle(langKey);
  const movieTagline = movie.getTagline(langKey);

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
            <MediaTrailerCard media={movie} />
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

              <div className={isMobile ? 'mb-1' : 'mb-3'}>
                <MediaOverview media={movie} type="movie" />
              </div>

              {!isMobile && (
                <div className="mb-3">
                  <MediaProvidersSection media={movie} />
                </div>
              )}

              {/* BARRA PULSANTI PREFERENZE */}
              <MediaPreferencesBar
                target={movie}
                variant={isMobile ? 'icons-plain' : 'default'}
                actionRight={
                  isMobile && (
                    <button
                      type="button"
                      onClick={() => setIsProvidersModalOpen(true)}
                      className="media-pref-platforms-btn"
                      aria-label={t('detail.platforms')}
                    >
                      <i className="bi bi-tv text-success" aria-hidden="true" />
                      <span>{t('detail.platforms')}</span>
                    </button>
                  )
                }
              />
            </div>
            <div className="col-12 col-lg-4">
              <MediaDetail media={movie} type="movie" />
            </div>
          </section>
        </div>

        {/* MODALE PIATTAFORME PER MOBILE */}
        {isMobile && (
          <MediaProvidersSection
            media={movie}
            isModal
            isOpen={isProvidersModalOpen}
            onClose={() => setIsProvidersModalOpen(false)}
          />
        )}

        {/* PORZIONE INFERIORE: CAROUSEL ATTORI & REGIA */}
        <CastCarousel cast={cast} title={t('cast.title')} />

        {/* REGIA & SCENEGGIATURA: DUE LISTE ORIZZONTALI DI NOMI */}
        <CrewCredits directors={directors} writers={writers} className="mb-4 mb-md-5" />

        {/* CAROUSEL CAMEO */}
        <CameoCarousel cameos={cameos} title={t('cameos.title')} />

        {/* SEZIONE: RECENSIONI UTENTI SCROLLABILI & FORM */}
        <ReviewSection
          initialReviews={reviews}
          targetKey={`movie:${movie.id}`}
          isModalOpen={isReviewModalOpen}
          onCloseModal={() => setIsReviewModalOpen(false)}
          title={isMobile ? t('reviews.sectionTitle') : `${t('reviews.sectionTitle')} - ${movieTitle}`}
        />
      </div>
    </div>
  );
}
