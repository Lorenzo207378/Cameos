import { useGoBack, useScrollToTop } from '../utils/dom/domUtils.js';
import { APP_ROUTES } from '../utils/appRoutes.js';
import { useEffect, useMemo, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import MediaCategoryLayout from '../components/media/MediaCategoryLayout.jsx';
import PageNotFound from './PageNotFound.jsx';
import LoadingScreen from '../components/LoadingScreen.jsx';
import { useTranslation } from '../contexts/LanguageContext.jsx';
import { useSeriesViewModel } from '../viewmodel/useViewModel.js';
import { SERIES_CATEGORY_CONFIG } from '../utils/media/mediaCategoryConfig.js';
import { getSeriesCarouselSections } from '../utils/media/mediaCategoryPresentation.js';
import '../css/media/mediaCategory.css';
import '../css/common/elements.css';

/** @type {Array<import('../models/Series.js').Series>} */
const EMPTY_SERIES = [];

/**
 * TVSeriesCategory
 * Pagina per visualizzare la griglia completa delle serie TV di una categoria.
 */
export default function TVSeriesCategory() {
  const { category } = useParams();
  const categoryKey = category || 'upcoming';
  const isValidCategory = Object.hasOwn(SERIES_CATEGORY_CONFIG, categoryKey);
  const { t, normalizedLang } = useTranslation();
  const { categorySeries, categoryPagination, loadSeriesFromCategory } = useSeriesViewModel({ language: normalizedLang });

  const categorySection = useMemo(
    () => (isValidCategory ? getSeriesCarouselSections(undefined, t).find((section) => section.key === categoryKey) : null),
    [categoryKey, isValidCategory, t]
  );

  const series = isValidCategory ? (categorySeries?.[categoryKey] || EMPTY_SERIES) : EMPTY_SERIES;
  const pagination = isValidCategory ? categoryPagination?.[categoryKey] : undefined;
  const hasMore = isValidCategory && Boolean(pagination?.hasMore);
  const isLoadingMore = Boolean(pagination?.loadingMore);
  const isWrongLanguage = Boolean(pagination?.language && pagination.language !== normalizedLang);
  const initialLoading = isValidCategory && series.length === 0 && (!pagination || pagination.loading);

  useScrollToTop(categoryKey, !initialLoading);

  useEffect(() => {
    if (!isValidCategory) return;
    void loadSeriesFromCategory(categoryKey, { page: 1, language: normalizedLang });
  }, [categoryKey, isValidCategory, normalizedLang, loadSeriesFromCategory]);

  const goBack = useGoBack(APP_ROUTES.series);

  const handleLoadMore = useCallback(async () => {
    if (!isValidCategory || isLoadingMore || !hasMore) return;
    if (isWrongLanguage) {
      await loadSeriesFromCategory(categoryKey, { page: 1, language: normalizedLang, force: true });
      return;
    }
    await loadSeriesFromCategory(categoryKey, { append: true, language: normalizedLang });
  }, [categoryKey, hasMore, isLoadingMore, isValidCategory, isWrongLanguage, loadSeriesFromCategory, normalizedLang]);

  const handleRetry = useCallback(() => {
    if (!isValidCategory) return;
    void loadSeriesFromCategory(categoryKey, { page: 1, language: normalizedLang, force: true });
  }, [categoryKey, isValidCategory, loadSeriesFromCategory, normalizedLang]);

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
      items={series}
      type="tv"
      upcoming={Boolean(SERIES_CATEGORY_CONFIG[categoryKey]?.isUpcoming)}
      hasMore={hasMore}
      isLoadingMore={isLoadingMore}
      error={pagination?.error}
      onBack={goBack}
      onLoadMore={handleLoadMore}
      onRetry={handleRetry}
    />
  );
}
