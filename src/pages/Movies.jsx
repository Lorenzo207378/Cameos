import { useCallback, useEffect, useMemo } from 'react';
import LoadingScreen from '../components/LoadingScreen.jsx';
import TrendingMediaCardSlider from '../components/media/TrendingMediaCardSlider.jsx';
import MediaCarousel from '../components/media/MediaCarousel.jsx';
import { useScrollToTop } from '../utils/dom/domUtils.js';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { MOVIE_CATEGORY_CONFIG } from '../utils/media/mediaCategoryConfig.js';
import { getMovieCarouselSections } from '../utils/media/mediaCategoryPresentation.js';
import { useMovieViewModel } from '../viewmodel/useViewModel.js';
import '../css/common/carouselControls.css';
import '../css/common/text.css';
import '../css/common/moviesAndSeries.css';

const MOVIE_CATEGORY_KEYS = Object.keys(MOVIE_CATEGORY_CONFIG);

export default function Movies() {
  const { t, normalizedLang } = useTranslation();

  const movieViewModel = useMovieViewModel({ language: normalizedLang });

  const {
    trendingMovies,
    categoryMovies,
    categoryPagination,
    feedLoaded,
    error: movieError,
    loadFilmsFeed,
    loadTrendingMovies,
    loadMoviesFromCategory
  } = movieViewModel;

  const isInitialLoading = !feedLoaded && trendingMovies.length === 0 && !movieError;

  useScrollToTop('movies', !isInitialLoading);

  // Fetch feed film (trending + upcoming + categories) from ViewModel on mount
  useEffect(() => {
    void loadFilmsFeed({ language: normalizedLang });
  }, [loadFilmsFeed, normalizedLang]);

  const carouselSections = useMemo(
    () => getMovieCarouselSections({ categoryMovies }, t),
    [categoryMovies, t]
  );

  const loadMoreByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of MOVIE_CATEGORY_KEYS) {
      handlers[key] = () => { void loadMoviesFromCategory(key, { append: true, language: normalizedLang }); };
    }
    return handlers;
  }, [loadMoviesFromCategory, normalizedLang]);

  const retryByCategory = useMemo(() => {
    /** @type {Record<string, () => void>} */
    const handlers = {};
    for (const key of MOVIE_CATEGORY_KEYS) {
      handlers[key] = () => { void loadMoviesFromCategory(key, { language: normalizedLang, force: true }); };
    }
    return handlers;
  }, [loadMoviesFromCategory, normalizedLang]);

  const handleRetryTrending = useCallback(() => {
    void loadTrendingMovies({ language: normalizedLang, force: true });
  }, [loadTrendingMovies, normalizedLang]);

  if (isInitialLoading) {
    return <LoadingScreen />;
  }

  return (
    <div className="catalog-page position-relative w-100">
      <div className="main-page w-100">
        <h1 className="visually-hidden">{t('nav.movies')}</h1>
        <TrendingMediaCardSlider
          items={trendingMovies}
          loading={!feedLoaded}
          error={movieError}
          onRetry={handleRetryTrending}
          className="mb-3"
        />

        {carouselSections.map(/** @returns {import('react').JSX.Element} */ (section) => {
          const pagination = categoryPagination?.[section.key];
          return (
            <MediaCarousel
              key={section.key}
              categoryKey={section.key}
              title={section.title}
              subtitle={section.subtitle}
              items={section.items}
              loading={!pagination || pagination.loading}
              error={pagination?.error}
              type="movie"
              upcoming={section.key === 'upcoming'}
              onLoadMore={loadMoreByCategory[section.key]}
              onRetry={retryByCategory[section.key]}
              hasMore={pagination?.language === normalizedLang && pagination.hasMore}
              isLoadingMore={pagination?.loadingMore}
              className="mb-3 mb-md-4"
            />
          );
        })}
      </div>
    </div>
  );
}
