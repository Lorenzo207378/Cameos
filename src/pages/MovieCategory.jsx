import { useGoBack, useScrollToTop } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import { useEffect, useMemo, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import MediaCategoryLayout from '../components/media/MediaCategoryLayout.jsx';
import PageNotFound from './PageNotFound.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useMovieViewModel } from '../viewmodel/useViewModel.js';
import { MOVIE_CATEGORY_CONFIG } from '../utils/media/mediaCategoryConfig.js';
import { getMovieCarouselSections } from '../utils/media/mediaCategoryPresentation.js';
import '../css/media/mediaCategory.css';
import '../css/common/elements.css';

/** @type {Array<import('../models/Movie.js').Movie>} */
const EMPTY_MOVIES = [];

/**
 * MovieCategory
 * Pagina per visualizzare la griglia completa dei film di una categoria.
 */
export default function MovieCategory() {
  const { category } = useParams();
  const categoryKey = category || 'upcoming';
  const isValidCategory = Object.hasOwn(MOVIE_CATEGORY_CONFIG, categoryKey);
  const { t, normalizedLang } = useTranslation();
  const { categoryMovies, categoryPagination, loadMoviesFromCategory } = useMovieViewModel({ language: normalizedLang });

  const categorySection = useMemo(
    () => (isValidCategory ? getMovieCarouselSections(undefined, t).find((section) => section.key === categoryKey) : null),
    [categoryKey, isValidCategory, t]
  );

  const movies = isValidCategory ? (categoryMovies?.[categoryKey] || EMPTY_MOVIES) : EMPTY_MOVIES;
  const pagination = isValidCategory ? categoryPagination?.[categoryKey] : undefined;
  const hasMore = isValidCategory && Boolean(pagination?.hasMore);
  const isLoadingMore = Boolean(pagination?.loadingMore);
  const isWrongLanguage = Boolean(pagination?.language && pagination.language !== normalizedLang);
  const initialLoading = isValidCategory && movies.length === 0 && (!pagination || pagination.loading);

  useScrollToTop(categoryKey, !initialLoading);

  useEffect(() => {
    if (!isValidCategory) return;
    void loadMoviesFromCategory(categoryKey, { page: 1, language: normalizedLang });
  }, [categoryKey, isValidCategory, normalizedLang, loadMoviesFromCategory]);

  const goBack = useGoBack(APP_ROUTES.movies);

  const handleLoadMore = useCallback(async () => {
    if (!isValidCategory || isLoadingMore || !hasMore) return;
    if (isWrongLanguage) {
      await loadMoviesFromCategory(categoryKey, { page: 1, language: normalizedLang, force: true });
      return;
    }
    await loadMoviesFromCategory(categoryKey, { append: true, language: normalizedLang });
  }, [categoryKey, hasMore, isLoadingMore, isValidCategory, isWrongLanguage, loadMoviesFromCategory, normalizedLang]);

  const handleRetry = useCallback(() => {
    if (!isValidCategory) return;
    void loadMoviesFromCategory(categoryKey, { page: 1, language: normalizedLang, force: true });
  }, [categoryKey, isValidCategory, loadMoviesFromCategory, normalizedLang]);

  if (!isValidCategory) {
    return <PageNotFound />;
  }

  if (initialLoading) {
    return <LoadingScreen />;
  }

  return (
    <MediaCategoryLayout
      title={categorySection?.title || categoryKey}
      subtitle={categorySection?.subtitle || ''}
      items={movies}
      type="movie"
      upcoming={categoryKey === 'upcoming'}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      error={pagination?.error}
      onBack={goBack}
      onLoadMore={handleLoadMore}
      onRetry={handleRetry}
    />
  );
}
